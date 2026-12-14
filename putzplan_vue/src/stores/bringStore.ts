import { computed, ref, watch, type Ref } from 'vue'
import { defineStore } from 'pinia'
import type {
  PostgrestError,
  RealtimeChannel,
  RealtimePostgresChangesPayload,
} from '@supabase/supabase-js'
import type { BringList, BringParticipant, BringShare, BringThing } from '@/types/Bring'
import { supabase } from '@/lib/supabase'
import { newId } from '@/lib/newId'
import { onSessionEnd } from '@/lib/sessionEnd'
import { rememberGuestParticipant, rememberedGuestParticipant } from '@/lib/guestIdentity'
import { isInFlight, runOptimistic } from '@/lib/optimistic'
import { mergeLoadedRows, type ChangeDuringLoad } from '@/lib/rowMerge'
import { sameThing, sortThings, withCount } from '@/lib/bringRules'
import { useAuthStore } from './authStore'
import { useHouseholdStore } from './householdStore'
import { useToastStore } from './toastStore'

/** Namensfarben der Teilnehmer, dunkel genug für Schrift auf Papier. */
const NAME_COLORS = ['#2b4a8f', '#c23c28', '#1a6350', '#8f6214', '#7b3f8c', '#1a5566', '#a8326b']

/** Zeilen einer Tabelle im Speicher: aus Laden, Realtime und eigenen Änderungen. */
function liveTable<T extends object>(table: string, keyOf: (row: T) => string) {
  const rows = ref([]) as Ref<T[]>
  // Was sich ändert, während ein Ladevorgang läuft, ist neuer als seine Antwort.
  let changed = new Map<string, ChangeDuringLoad<T>>()

  const find = (key: string) => rows.value.find((row) => keyOf(row) === key)
  const put = (row: T) => {
    const key = keyOf(row)
    changed.set(key, { kind: 'upsert', row })
    const index = rows.value.findIndex((r) => keyOf(r) === key)
    if (index === -1) rows.value.push(row)
    else rows.value[index] = row
  }
  const drop = (key: string) => {
    changed.set(key, { kind: 'remove' })
    rows.value = rows.value.filter((row) => keyOf(row) !== key)
  }
  const version = (row: T | undefined) =>
    row && 'updated_at' in row ? Date.parse(String(row.updated_at)) || 0 : 0

  /** Lädt die Zeilen; übernommen werden sie erst mit dem Aufruf des Ergebnisses. */
  const fetch = async (householdId: string): Promise<() => void> => {
    changed = new Map()
    const { data, error } = await supabase.from(table).select('*').eq('household_id', householdId)
    if (error) throw error
    return () => {
      rows.value = mergeLoadedRows({
        loaded: data as T[],
        current: rows.value,
        keyOf,
        keepLocal: isInFlight,
        changedDuringLoad: changed,
      })
    }
  }

  /**
   * Meldung von Realtime. Eigene, noch laufende Änderungen gelten lokal, und das
   * verspätete Echo eines überholten Tipps fällt weg: sonst spränge die Zahl
   * zurück, und der nächste Tipp zählte von dort weiter.
   */
  const receive = (payload: RealtimePostgresChangesPayload<T>) => {
    const key = keyOf((payload.eventType === 'DELETE' ? payload.old : payload.new) as T)
    if (isInFlight(key)) return
    if (payload.eventType === 'DELETE') drop(key)
    else if (version(payload.new) >= version(find(key))) put(payload.new)
  }

  return { table, rows, find, put, drop, fetch, receive }
}

const shareKey = (thingId: string, participantId: string) => `${thingId}:${participantId}`

/**
 * **Mitbringlisten** des Haushalts (CONTEXT.md § Mitbringliste): laden, live
 * halten und sich eintragen. Die Regeln stehen in `@/lib/bringRules`.
 *
 * Verwaltet sich selbst wie der Töpfe-Store: sobald ein Haushalt da ist, lädt
 * er und abonniert die Änderungen; wechselt oder endet der Haushalt, räumt er
 * ab. Ohne Offline-Warteschlange.
 */
export const useBringStore = defineStore('bring', () => {
  const listTable = liveTable<BringList>('bring_lists', (l) => l.list_id)
  const participantTable = liveTable<BringParticipant>(
    'bring_participants',
    (p) => p.participant_id,
  )
  const thingTable = liveTable<BringThing>('bring_things', (t) => t.thing_id)
  const shareTable = liveTable<BringShare>('bring_shares', (s) =>
    shareKey(s.thing_id, s.participant_id),
  )

  const loaded = ref(false)
  const openListId = ref<string | null>(null)

  let channel: RealtimeChannel | null = null
  let activeHouseholdId: string | null = null

  const authStore = useAuthStore()
  const householdStore = useHouseholdStore()
  const toastStore = useToastStore()

  // ---------------------------------------------------------------
  // Lesen
  // ---------------------------------------------------------------

  /** Älteste zuerst, wie bei den anderen Listen. */
  const lists = computed(() =>
    [...listTable.rows.value].sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)),
  )
  /** Die aufgeschlagene Liste: die gewählte, sonst die erste. */
  const currentList = computed(
    () => lists.value.find((l) => l.list_id === openListId.value) ?? lists.value[0] ?? null,
  )
  const currentListId = computed({
    get: () => currentList.value?.list_id ?? null,
    set: (listId: string | null) => (openListId.value = listId),
  })

  const thingsOf = (listId: string): BringThing[] =>
    sortThings(thingTable.rows.value.filter((t) => t.list_id === listId))

  // Der Browser-Speicher ist nicht reaktiv: jede Wahl zählt hoch, damit die Anzeigen neu rechnen.
  const guestChoices = ref(0)

  /** Gast: „Das bin ich“. */
  const chooseGuestParticipant = (listId: string, participantId: string) => {
    rememberGuestParticipant(localStorage, listId, participantId)
    guestChoices.value++
  }

  /**
   * Der eigene Teilnehmer auf einer Liste, falls man einer ist: bei Mitgliedern
   * über das Konto, bei Gästen, wen sie gewählt haben.
   */
  const myParticipantId = (listId: string): string | null => {
    if (authStore.isGuest) {
      void guestChoices.value
      return rememberedGuestParticipant(
        localStorage,
        listId,
        participantTable.rows.value
          .filter((p) => p.list_id === listId)
          .map((p) => p.participant_id),
      )
    }
    const userId = authStore.user?.id
    if (!userId) return null
    return (
      participantTable.rows.value.find((p) => p.list_id === listId && p.user_id === userId)
        ?.participant_id ?? null
    )
  }

  const myShare = (thing: BringThing): BringShare | undefined => {
    const me = myParticipantId(thing.list_id)
    return me ? shareTable.find(shareKey(thing.thing_id, me)) : undefined
  }

  /** Teilnehmer in der Reihenfolge, in der sie dazukamen, mit Anzeigename und Farbe. */
  const participantsOf = (listId: string) => {
    const me = myParticipantId(listId)
    return participantTable.rows.value
      .filter((p) => p.list_id === listId)
      .sort(
        (a, b) =>
          Date.parse(a.created_at) - Date.parse(b.created_at) ||
          (a.participant_id < b.participant_id ? -1 : 1),
      )
      .map((p, index) => ({
        id: p.participant_id,
        // Bei Mitgliedern der heutige Anzeigename: er ändert sich in den Einstellungen.
        name:
          householdStore.householdMembers.find((m) => m.user_id === p.user_id)?.display_name ??
          p.name,
        symbol: p.symbol,
        color: NAME_COLORS[index % NAME_COLORS.length]!,
        isMe: p.participant_id === me,
        isMember: p.user_id !== null,
      }))
  }

  /** Anteile an einer Sache, je mit ihrem Teilnehmer. */
  const sharesOf = (thing: BringThing) =>
    participantsOf(thing.list_id).flatMap((person) => {
      const share = shareTable.find(shareKey(thing.thing_id, person.id))
      return share ? [{ person, count: share.count, note: share.note }] : []
    })

  // ---------------------------------------------------------------
  // Laden und Realtime
  // ---------------------------------------------------------------

  /** Als Mitglied Teilnehmer aller Listen werden; die Datenbank vergibt Name und Tier. */
  const joinLists = async (householdId: string) => {
    const { data, error } = await supabase.rpc('join_bring_lists')
    if (error) throw error
    if (householdId !== activeHouseholdId) return
    for (const participant of data as BringParticipant[]) participantTable.put(participant)
  }

  const load = async () => {
    const householdId = activeHouseholdId
    if (!householdId) return
    try {
      const applyLoaded = await Promise.all([
        listTable.fetch(householdId),
        participantTable.fetch(householdId),
        thingTable.fetch(householdId),
        shareTable.fetch(householdId),
      ])
      if (householdId !== activeHouseholdId) return
      for (const apply of applyLoaded) apply()
      loaded.value = true
      if (!authStore.isGuest && lists.value.some((l) => !myParticipantId(l.list_id))) {
        await joinLists(householdId)
      }
    } catch (error) {
      console.error('Error loading bring lists:', error)
      if (!loaded.value) {
        toastStore.showToast('Mitbringlisten konnten nicht geladen werden', 'error')
      }
    }
  }

  const onVisible = () => {
    if (document.visibilityState === 'visible') void load()
  }

  const reset = () => {
    if (channel) void supabase.removeChannel(channel)
    channel = null
    document.removeEventListener('visibilitychange', onVisible)
    activeHouseholdId = null
    loaded.value = false
    listTable.rows.value = []
    participantTable.rows.value = []
    thingTable.rows.value = []
    shareTable.rows.value = []
  }

  const subscribe = (householdId: string) => {
    const on = (table: string) =>
      ({
        event: '*',
        schema: 'public',
        table,
        filter: `household_id=eq.${householdId}`,
      }) as const
    channel = supabase
      .channel(`bring-${householdId}-${Date.now()}`)
      .on('postgres_changes', on(listTable.table), listTable.receive)
      .on('postgres_changes', on(participantTable.table), participantTable.receive)
      .on('postgres_changes', on(thingTable.table), thingTable.receive)
      .on('postgres_changes', on(shareTable.table), shareTable.receive)
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') void load()
      })
    document.addEventListener('visibilitychange', onVisible)
  }

  // ---------------------------------------------------------------
  // Listen
  // ---------------------------------------------------------------

  const failed = (message: string, error: unknown): false => {
    console.error(`${message}:`, error)
    toastStore.showToast(message, 'error')
    return false
  }

  const createList = async (name: string): Promise<BringList | false> => {
    const { data, error } = await supabase
      .from('bring_lists')
      .insert({ list_id: newId(), household_id: activeHouseholdId, name: name.trim() })
      .select()
      .single<BringList>()
    if (error) return failed('Liste konnte nicht erstellt werden', error)
    // Die Teilnehmer hat die Datenbank mit der Liste angelegt.
    await load()
    listTable.put(data)
    currentListId.value = data.list_id
    return data
  }

  const renameList = async (listId: string, name: string): Promise<boolean> => {
    const { data, error } = await supabase
      .from('bring_lists')
      .update({ name: name.trim() })
      .eq('list_id', listId)
      .select()
      .single<BringList>()
    if (error) return failed('Liste konnte nicht umbenannt werden', error)
    listTable.put(data)
    return true
  }

  const deleteList = async (listId: string): Promise<boolean> => {
    const { error } = await supabase.from('bring_lists').delete().eq('list_id', listId)
    if (error) return failed('Liste konnte nicht gelöscht werden', error)
    listTable.drop(listId)
    return true
  }

  /** Gast: sich mit Name und Tier eintragen. */
  const joinAsGuest = async (listId: string, name: string, symbol: string): Promise<boolean> => {
    const { data, error } = await supabase.rpc('join_bring_list_as_guest', {
      p_list_id: listId,
      p_name: name.trim(),
      p_symbol: symbol,
    })
    if (error?.code === '23505') {
      // Gerade vergeben: mit den neuen Teilnehmern erklärt es die Namenswahl.
      await load()
      return false
    }
    if (error) return failed('Eintragen hat nicht geklappt', error)
    const participant = data as BringParticipant
    participantTable.put(participant)
    chooseGuestParticipant(listId, participant.participant_id)
    return true
  }

  // ---------------------------------------------------------------
  // Sachen und Anteile
  // ---------------------------------------------------------------

  /** Zeilen, an denen eigene Änderungen laufen: ihr Stand in der Datenbank, und ob schon eine scheiterte. */
  const running = new Map<string, { saved: object | undefined; failed: boolean }>()

  /**
   * Eine Zeile ändern, sofort sichtbar. Nach der letzten laufenden Änderung gilt
   * der Stand der Datenbank, ob sie geklappt hat oder nicht.
   */
  const saveRow = async <T extends object>(
    table: ReturnType<typeof liveTable<T>>,
    key: string,
    next: T,
    write: () => PromiseLike<{ data: T | null; error: PostgrestError | null }>,
  ): Promise<boolean> => {
    const run = running.get(key) ?? { saved: table.find(key), failed: false }
    running.set(key, run)

    const ok = await runOptimistic({
      entityId: key,
      apply: () => {
        table.put(next)
        return next
      },
      commit: async () => {
        const { data, error } = await write()
        if (error) throw error
        run.saved = data!
      },
      // Nicht je Änderung: ein späterer Tipp läuft womöglich noch.
      revert: () => {},
      onError: (error) => {
        // Eine Meldung, auch wenn mehrere schnelle Tipps scheitern.
        if (!run.failed) {
          const taken = (error as PostgrestError).code === '23505'
          toastStore.showToast(
            taken ? 'Das steht schon auf der Liste' : 'Konnte nicht gespeichert werden',
            'error',
          )
        }
        run.failed = true
      },
    }).settled

    if (!isInFlight(key)) {
      running.delete(key)
      if (run.saved) table.put(run.saved as T)
      else table.drop(key)
      // Vielleicht gibt es die Sache nicht mehr.
      if (run.failed) void load()
    }
    return ok
  }

  /** Notizen für die ganze Liste; nur Mitglieder schreiben sie. */
  const updateNotes = async (listId: string, text: string): Promise<boolean> => {
    const before = listTable.find(listId)
    if (!before) return false
    const notes = text.trim() || null
    return saveRow(listTable, listId, { ...before, notes }, () =>
      supabase
        .from('bring_lists')
        .update({ notes })
        .eq('list_id', listId)
        .select()
        .single<BringList>(),
    )
  }

  /** Was für alle gilt: Name, gebrauchte Menge, Notiz. */
  const updateThing = async (
    thing: BringThing,
    patch: Partial<Pick<BringThing, 'name' | 'need' | 'note'>>,
  ): Promise<boolean> => {
    const before = thingTable.find(thing.thing_id)
    // Beim Löschen schließt ihr Fenster und speichert noch, was darin getippt ist.
    if (!before) return false
    return saveRow(thingTable, thing.thing_id, { ...before, ...patch }, () =>
      supabase
        .from('bring_things')
        .update(patch)
        .eq('thing_id', thing.thing_id)
        .select()
        .single<BringThing>(),
    )
  }

  /** Eine Sache löschen, samt allem, was dafür zugesagt ist. */
  const deleteThing = async (thing: BringThing): Promise<boolean> => {
    const { error } = await supabase.from('bring_things').delete().eq('thing_id', thing.thing_id)
    if (error) return failed('Konnte nicht gelöscht werden', error)
    thingTable.drop(thing.thing_id)
    return true
  }

  /** Der Anteil eines Teilnehmers an einer Sache. */
  const shareOf = (thing: BringThing, participantId: string): BringShare | undefined =>
    shareTable.find(shareKey(thing.thing_id, participantId))

  /** Den eigenen Anteil ändern; gespeichert werden nur die Felder in `patch`. */
  const updateMyShare = async (
    thing: BringThing,
    patch: Partial<Pick<BringShare, 'count' | 'note' | 'got'>>,
  ): Promise<boolean> => {
    const participantId = myParticipantId(thing.list_id)
    if (!participantId) return failed('Du bist auf dieser Liste noch nicht dabei', thing.list_id)
    return updateShare(thing, participantId, patch)
  }

  /**
   * Den Anteil irgendeines Teilnehmers ändern. Die Liste läuft auf
   * Vertrauensbasis (CONTEXT.md § Mitbringliste): jeder darf für jeden eintragen,
   * und die Datenbank erlaubt es auch.
   */
  const updateShare = async (
    thing: BringThing,
    participantId: string,
    patch: Partial<Pick<BringShare, 'count' | 'note' | 'got'>>,
  ): Promise<boolean> => {
    if (!thingTable.find(thing.thing_id)) return false
    const ids = {
      thing_id: thing.thing_id,
      participant_id: participantId,
      list_id: thing.list_id,
      household_id: thing.household_id,
    }
    const key = shareKey(thing.thing_id, participantId)
    const before = shareTable.find(key) ?? {
      ...ids,
      count: 0,
      note: '',
      got: false,
      updated_at: '',
    }
    return saveRow(shareTable, key, { ...before, ...patch }, () =>
      supabase
        .from('bring_shares')
        .upsert({ ...ids, ...patch }, { onConflict: 'thing_id,participant_id' })
        .select()
        .single<BringShare>(),
    )
  }

  /** „Ich +“ und „−“: so viel mehr oder weniger bringe ich mit. */
  const bumpMyCount = (thing: BringThing, by: number): Promise<boolean> => {
    const share = myShare(thing)
    return updateMyShare(thing, withCount(share, (share?.count ?? 0) + by))
  }

  /**
   * Eine Sache hinzufügen. Steht sie schon auf der Liste, kommt die Menge dort
   * dazu: mit `iBring` zum eigenen Anteil, sonst zur gebrauchten Menge.
   */
  const addThing = async (
    listId: string,
    name: string,
    count: number,
    iBring: boolean,
  ): Promise<boolean> => {
    let thing = iBring ? sameThing(thingsOf(listId), name) : undefined
    if (!thing) {
      // Den Namen prüft die Datenbank: vielleicht trägt ihn gerade jemand anderes ein.
      const { data, error } = await supabase.rpc('add_bring_thing', {
        p_list_id: listId,
        p_name: name,
        p_need: count,
        p_raise: !iBring,
      })
      thing = (data as BringThing[] | null)?.[0]
      if (!thing) return failed('Konnte nicht hinzugefügt werden', error)
      thingTable.put(thing)
    }
    if (iBring) void bumpMyCount(thing, count)
    return true
  }

  // ---------------------------------------------------------------
  // Gelöschtes zurückholen (Rückgängig des Assistenten)
  // ---------------------------------------------------------------

  /** Alles, was gerade zu einer Liste gehört, für `restore`. */
  const snapshot = (listId: string) => {
    const on = (row: { list_id: string }) => row.list_id === listId
    return {
      list: listTable.find(listId)!,
      participants: participantTable.rows.value.filter(on),
      things: thingTable.rows.value.filter(on),
      shares: shareTable.rows.value.filter(on),
    }
  }

  const insertRows = async <T extends object>(
    table: ReturnType<typeof liveTable<T>>,
    rows: readonly T[],
  ) => {
    if (rows.length === 0) return
    const { data, error } = await supabase.from(table.table).insert(rows).select()
    if (error) throw error
    for (const row of data as T[]) table.put(row)
  }

  /**
   * Holt gelöschte Sachen mit ihren Anteilen zurück, mit `list` die ganze Liste.
   * Deren Mitglieder trägt die Datenbank dabei neu ein; Gäste und ihre Anteile
   * kommen nicht zurück.
   */
  const restore = async ({
    list,
    participants,
    things,
    shares,
  }: Omit<ReturnType<typeof snapshot>, 'list'> & { list?: BringList }): Promise<boolean> => {
    try {
      let now = participants
      if (list) {
        await insertRows(listTable, [list])
        const { data, error } = await supabase
          .from('bring_participants')
          .select('*')
          .eq('list_id', list.list_id)
        if (error) throw error
        now = data as BringParticipant[]
        for (const participant of now) participantTable.put(participant)
      }
      await insertRows(thingTable, things)
      const back = shares.flatMap((share) => {
        const before = participants.find((p) => p.participant_id === share.participant_id)
        const person = now.find(
          (p) => p === before || (!!p.user_id && p.user_id === before?.user_id),
        )
        return person ? [{ ...share, participant_id: person.participant_id }] : []
      })
      await insertRows(shareTable, back)
      return true
    } catch (error) {
      console.error('Error restoring bring list rows:', error)
      return false
    }
  }

  watch(
    () => householdStore.currentHousehold?.household_id ?? null,
    (householdId) => {
      if (householdId === activeHouseholdId) return
      reset()
      if (!householdId) return
      activeHouseholdId = householdId
      subscribe(householdId)
    },
    { immediate: true },
  )

  onSessionEnd(reset)

  return {
    loaded,
    load,
    lists,
    currentList,
    currentListId,
    thingsOf,
    participantsOf,
    sharesOf,
    myShare,
    shareOf,
    chooseGuestParticipant,
    joinAsGuest,
    createList,
    renameList,
    updateNotes,
    deleteList,
    addThing,
    updateMyShare,
    updateShare,
    bumpMyCount,
    updateThing,
    deleteThing,
    snapshot,
    restore,
  }
})
