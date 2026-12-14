/**
 * Die Werkzeuge des Assistenten für Mitbringlisten (CONTEXT.md § Mitbringliste).
 * Anlegen, Umbenennen und die Notiz zur Liste stehen bei den anderen Listen (`listTools.ts`).
 *
 * Eintragen kann er für jeden Teilnehmer: die Liste läuft auf Vertrauensbasis,
 * jeder darf für jeden ändern. „Mein Einkauf“ abhaken nur für die Person, die
 * fragt, denn die Häkchen sieht nur sie selbst.
 */
import type { useBringStore } from '@/stores/bringStore'
import type { BringList, BringShare, BringThing } from '@/types/Bring'
import { coverage, sameThing, withCount } from '@/lib/bringRules'
import { BRING_COUNT_MAX } from '@/lib/limits'
import { guestLinkLoss, label, outcomeOf, type ListToolStores } from './listTools'
import type { AssistantPage, AssistantTool, Change, ChangedEntry, ToolOutcome } from './tools'

/** Der Teil des Stores, den die Werkzeuge brauchen. */
export type BringToolStore = Pick<
  ReturnType<typeof useBringStore>,
  | 'lists'
  | 'thingsOf'
  | 'participantsOf'
  | 'sharesOf'
  | 'myShare'
  | 'shareOf'
  | 'createList'
  | 'renameList'
  | 'updateNotes'
  | 'deleteList'
  | 'addThing'
  | 'updateThing'
  | 'updateMyShare'
  | 'updateShare'
  | 'deleteThing'
  | 'snapshot'
  | 'restore'
>

type Stores = Pick<ListToolStores, 'bring' | 'guestLinks'>
type Input = Record<string, unknown>

const pageOf = (listId: string): AssistantPage => ({ area: 'bring', listId })

/** Führt ein Werkzeug auf der Liste aus, die der Aufruf nennt. */
async function onList(
  stores: Stores,
  input: Input,
  run: (stores: Stores, list: BringList, input: Input) => ToolOutcome | Promise<ToolOutcome>,
): Promise<ToolOutcome> {
  const listId = String(input.list_id ?? '')
  const list = stores.bring.lists.find((l) => l.list_id === listId)
  if (list) return run(stores, list, input)
  return { result: `Unbekannte list_id ${listId} (keine Mitbringliste)`, isError: true }
}

const objects = (value: unknown) => (Array.isArray(value) ? (value as Input[]) : [])
const textOf = (value: unknown) => (typeof value === 'string' ? value.trim() : undefined)
/** Eine gebrauchte Menge, wie die Datenbank sie annimmt. */
const needOf = (value: unknown) =>
  Math.min(BRING_COUNT_MAX, Math.max(1, Math.floor(Number(value) || 1)))

/** Sammelt, was ein Aufruf geändert hat, je Sache eine rücknehmbare Änderung. */
function createReport() {
  const done: string[] = []
  const failed: string[] = []
  const hints: string[] = []
  const changes: Change[] = []
  const changed: ChangedEntry[] = []
  return {
    done(thing: BringThing, line: string, undo: () => Promise<boolean>, removed = false) {
      done.push(`${line} (id ${thing.thing_id})`)
      changes.push({ summary: `✓ ${line}`, undo })
      changed.push({
        id: thing.thing_id,
        page: pageOf(thing.list_id),
        ...(removed ? { removed: true } : {}),
      })
    },
    failed: (name: string) => void failed.push(name),
    /** Warum nichts zu ändern war; geht nur an Claude. */
    hint: (why: string) => void hints.push(why),
    outcome: (): ToolOutcome => {
      const hint = hints.join('; ')
      if (done.length + failed.length === 0) {
        return { result: `Nichts geändert. ${hint}`, isError: true }
      }
      const outcome = outcomeOf(done, failed, changes, changed, {
        result: `Erledigt: ${done.join('; ')}`,
        summary: `✓ ${changes.map((c) => c.summary.slice(2)).join('; ')}`,
        nothing: 'Nichts geändert.',
        failedSummary: 'nicht geändert',
      })
      return hint ? { ...outcome, result: `${outcome.result} Nicht geändert: ${hint}` } : outcome
    },
  }
}

const withNote = (text: string, note: string | undefined) => (note ? `${text}, ${note}` : text)

/** Wessen Anteil: der Nutzer, der fragt, oder ein anderer Teilnehmer. */
type Bringer = { id: string | null; name: string; isMe: boolean }

const ME: Bringer = { id: null, name: '', isMe: true }

/**
 * Der Teilnehmer zu einem genannten Namen; ohne Namen der Nutzer selbst.
 * Unbekannt → Hinweis mit den Teilnehmern der Liste.
 */
function bringerOf(
  store: BringToolStore,
  listId: string,
  name: unknown,
): Bringer | { unknown: string } {
  const wanted = textOf(name)?.toLowerCase()
  if (!wanted) return ME
  const people = store.participantsOf(listId)
  const person = people.find((p) => p.name.trim().toLowerCase() === wanted)
  if (!person) {
    return {
      unknown: `kein Teilnehmer „${textOf(name)}“ (Teilnehmer: ${people.map((p) => p.name).join(', ')})`,
    }
  }
  return person.isMe ? ME : { id: person.id, name: person.name, isMe: false }
}

const shareFor = (store: BringToolStore, thing: BringThing, who: Bringer) =>
  who.isMe ? store.myShare(thing) : store.shareOf(thing, who.id!)

const saveShare = (
  store: BringToolStore,
  thing: BringThing,
  who: Bringer,
  patch: Partial<Pick<BringShare, 'count' | 'note' | 'got'>>,
) => (who.isMe ? store.updateMyShare(thing, patch) : store.updateShare(thing, who.id!, patch))

/** Einen Anteil ändern, mit der Zeile dazu und der Rücknahme. */
async function changeShare(
  store: BringToolStore,
  list: BringList,
  thing: BringThing,
  who: Bringer,
  count: number,
  note: string | undefined,
) {
  const share = shareFor(store, thing, who)
  const before: Pick<BringShare, 'count' | 'note' | 'got'> = {
    count: share?.count ?? 0,
    note: share?.note ?? '',
    got: share?.got ?? false,
  }
  const next = withCount(share, count)
  const ok = await saveShare(store, thing, who, {
    ...next,
    ...(note === undefined ? {} : { note }),
  })
  const forWhom = who.isMe ? '' : ` für ${who.name}`
  const line = next.count
    ? `eingetragen${forWhom}: ${withNote(label(thing.name, next.count), note)} (${list.name})`
    : `ausgetragen${forWhom}: ${thing.name} (${list.name})`
  return { ok, line, undo: () => saveShare(store, thing, who, before) }
}

function readList({ bring }: Stores, list: BringList): ToolOutcome {
  const listId = list.list_id
  const rows = bring.thingsOf(listId).map((thing) => {
    const shares = bring.sharesOf(thing).filter((s) => s.count > 0)
    const { total, complete } = coverage(thing, shares)
    const parts = [
      `${total} von ${thing.need} zugesagt`,
      ...(thing.note ? [`Notiz für alle: ${thing.note}`] : []),
      ...shares.map(({ person, count, note }) => {
        const got = person.isMe && bring.myShare(thing)?.got
        // Mit Doppelpunkt: „qc-agent 3“ las Claude als den Namen eines anderen.
        return (
          `${person.isMe ? 'der Nutzer selbst' : person.name}: ${count}` +
          `${note ? ` (Notiz: ${note})` : ''}${got ? ' (schon besorgt)' : ''}`
        )
      }),
    ]
    return { complete, line: `- ${thing.name}: ${parts.join('; ')} (id ${thing.thing_id})` }
  })
  const section = (title: string, complete: boolean) => {
    const lines = rows.filter((r) => r.complete === complete).map((r) => r.line)
    return lines.length ? [`${title}:`, ...lines] : [`${title}: nichts`]
  }
  const people = bring
    .participantsOf(listId)
    .map((p) => (p.isMe ? `${p.name} (der Nutzer, der fragt)` : p.name))
  return {
    result: [
      `Mitbringliste „${list.name}“ (id ${listId})`,
      ...(list.notes ? [`Notiz zur Liste: ${list.notes}`] : []),
      `Teilnehmer: ${people.join(', ')}`,
      ...section('Fehlt noch', false),
      ...section('Vollständig', true),
    ].join('\n'),
  }
}

async function addThings({ bring }: Stores, list: BringList, input: Input): Promise<ToolOutcome> {
  const listId = list.list_id
  const report = createReport()
  for (const raw of objects(input.things)) {
    const name = textOf(raw.name)
    if (!name) continue
    const quantity = needOf(raw.quantity)
    const who = textOf(raw.brought_by) ? bringerOf(bring, listId, raw.brought_by) : ME
    if ('unknown' in who) {
      report.hint(`${name}: ${who.unknown}`)
      continue
    }
    const iBring = raw.i_bring === true || !!textOf(raw.brought_by)
    const note = textOf(raw.note)
    const before = sameThing(bring.thingsOf(listId), name)

    if (!before || !iBring) {
      if (!(await bring.addThing(listId, name, quantity, false))) {
        report.failed(name)
        continue
      }
    }
    const thing = sameThing(bring.thingsOf(listId), name)!
    /** Die neue Sache löschen; haben andere inzwischen zugesagt, nur den eingetragenen Anteil zurücknehmen. */
    const remove = async (withdraw?: () => Promise<boolean>) => {
      const promised = bring
        .sharesOf(thing)
        .some((s) => s.count > 0 && (who.isMe ? !s.person.isMe : s.person.id !== who.id))
      if (!promised) return bring.deleteThing(thing)
      return withdraw ? withdraw() : false
    }

    if (iBring) {
      const had = shareFor(bring, thing, who)?.count ?? 0
      const share = await changeShare(bring, list, thing, who, had + quantity, note)
      if (share.ok) report.done(thing, share.line, before ? share.undo : () => remove(share.undo))
      else if (before) report.failed(name)
      else {
        // Die Sache steht trotzdem auf der Liste.
        report.done(thing, `fehlt noch: ${label(name, quantity)} (${list.name})`, () => remove())
        report.failed(`${who.isMe ? 'den Nutzer' : who.name} bei ${name} eintragen`)
      }
      continue
    }
    if (note) await bring.updateThing(thing, { note })
    const needed = before ? `${thing.name}, jetzt ${thing.need} gebraucht` : label(name, quantity)
    report.done(
      thing,
      `fehlt noch: ${withNote(needed, note)} (${list.name})`,
      before
        ? () => bring.updateThing(thing, { need: before.need, note: before.note })
        : () => remove(),
    )
  }
  return report.outcome()
}

/** Die Sache zu einer ID, mit ihrer Liste. */
function findThing({ bring }: Stores, thingId: string) {
  for (const list of bring.lists) {
    const thing = bring.thingsOf(list.list_id).find((t) => t.thing_id === thingId)
    if (thing) return { list, thing }
  }
  return null
}

/** Wie `findThing`; eine unbekannte ID nennt der Bericht. */
function findOrHint(stores: Stores, id: unknown, report: ReturnType<typeof createReport>) {
  const found = findThing(stores, String(id ?? ''))
  if (!found) report.hint(`unbekannte thing_id ${id}`)
  return found
}

async function setShares(stores: Stores, input: Input): Promise<ToolOutcome> {
  const report = createReport()
  for (const raw of objects(input.things)) {
    const found = findOrHint(stores, raw.thing_id, report)
    if (!found) continue
    const { list, thing } = found
    const who = bringerOf(stores.bring, list.list_id, raw.person)
    if ('unknown' in who) {
      report.hint(`${thing.name}: ${who.unknown}`)
      continue
    }
    const current = shareFor(stores.bring, thing, who)
    const count = Number(raw.count ?? current?.count ?? 0)
    if (raw.count === undefined && count === 0) {
      const whom = who.isMe ? 'der Nutzer' : who.name
      report.hint(`${thing.name}: ${whom} bringt davon nichts mit, count fehlt`)
      continue
    }
    const note = textOf(raw.note)
    if (current && count === current.count && (note ?? current.note) === current.note) {
      report.hint(`${thing.name}: steht schon so da`)
      continue
    }
    const share = await changeShare(stores.bring, list, thing, who, count, note)
    if (share.ok) report.done(thing, share.line, share.undo)
    else report.failed(thing.name)
  }
  return report.outcome()
}

const idsOf = (input: Input) => (Array.isArray(input.thing_ids) ? input.thing_ids.map(String) : [])

async function checkMyThings(stores: Stores, input: Input): Promise<ToolOutcome> {
  const { bring } = stores
  const got = input.got !== false
  const report = createReport()
  for (const id of idsOf(input)) {
    const found = findOrHint(stores, id, report)
    if (!found) continue
    const { list, thing } = found
    const mine = bring.myShare(thing)
    if (!mine?.count) {
      report.hint(`${thing.name}: bringt der Nutzer nicht mit`)
    } else if (mine.got === got) {
      report.hint(`${thing.name}: steht schon so da`)
    } else if (await bring.updateMyShare(thing, { got })) {
      report.done(
        thing,
        `${got ? 'besorgt' : 'wieder offen'}: ${thing.name} (Mein Einkauf, ${list.name})`,
        () => bring.updateMyShare(thing, { got: !got }),
      )
    } else report.failed(thing.name)
  }
  return report.outcome()
}

async function updateThings(stores: Stores, input: Input): Promise<ToolOutcome> {
  const { bring } = stores
  const report = createReport()
  for (const raw of objects(input.things)) {
    const found = findOrHint(stores, raw.thing_id, report)
    if (!found) continue
    const { list, thing } = found
    const { name, need, note } = thing
    const patch = {
      name: textOf(raw.name) || name,
      need: raw.need === undefined ? need : needOf(raw.need),
      note: textOf(raw.note) ?? note,
    }
    const what = [
      ...(patch.name !== name ? [`„${patch.name}“`] : []),
      ...(patch.need !== need ? [`${patch.need} gebraucht`] : []),
      ...(patch.note !== note ? [patch.note ? `Notiz „${patch.note}“` : 'ohne Notiz'] : []),
    ]
    if (what.length === 0) report.hint(`${name}: steht schon so da`)
    else if (await bring.updateThing(thing, patch)) {
      report.done(thing, `geändert: ${name} → ${what.join(', ')} (${list.name})`, () =>
        bring.updateThing(thing, { name, need, note }),
      )
    } else report.failed(name)
  }
  return report.outcome()
}

async function deleteThings(stores: Stores, input: Input): Promise<ToolOutcome> {
  const { bring } = stores
  const ids = idsOf(input)
  const targets = ids.flatMap((id) => findThing(stores, id) ?? [])
  if (targets.length === 0 || targets.length < ids.length) {
    return { result: `Nichts gelöscht, unbekannte thing_ids in: ${ids.join(', ')}`, isError: true }
  }
  // Mit der Sache verschwindet, was andere dafür zugesagt haben.
  const what = targets.map(({ thing }) => {
    const others = bring.sharesOf(thing).filter((s) => s.count > 0 && !s.person.isMe)
    const names = others.map((s) => s.person.name).join(', ')
    return names ? `${thing.name} (zugesagt von ${names})` : thing.name
  })
  const lists = [...new Set(targets.map((t) => t.list.name))]
  return {
    result: 'Wartet auf die Bestätigung des Nutzers.',
    deleteCard: {
      what: `${what.join(', ')} (${lists.join(', ')})`,
      confirm: async () => {
        const report = createReport()
        for (const { list, thing } of targets) {
          const { participants, shares } = bring.snapshot(list.list_id)
          if (!(await bring.deleteThing(thing))) {
            report.failed(thing.name)
            continue
          }
          report.done(
            thing,
            `gelöscht: ${thing.name} (${list.name})`,
            () =>
              bring.restore({
                participants,
                things: [thing],
                shares: shares.filter((s) => s.thing_id === thing.thing_id),
              }),
            true,
          )
        }
        return report.outcome()
      },
    },
  }
}

async function deleteList(stores: Stores, list: BringList): Promise<ToolOutcome> {
  const { bring } = stores
  const listId = list.list_id
  // Der Stand von jetzt, zum Zurückholen.
  const snapshot = bring.snapshot(listId)
  const things = snapshot.things.length
  const what =
    `Mitbringliste „${snapshot.list.name}“ ` +
    (things ? `mit ${things} ${things === 1 ? 'Sache' : 'Sachen'}` : 'ohne Sachen')
  const guests = snapshot.participants
    .filter(
      (p) =>
        !p.user_id &&
        snapshot.shares.some((s) => s.participant_id === p.participant_id && s.count > 0),
    )
    .map((p) => p.name)
  const guestLoss = guests.length
    ? `; mit Rückgängig kommt nicht zurück, was Gäste zugesagt haben (${guests.join(', ')})`
    : ''
  return {
    result: 'Wartet auf die Bestätigung des Nutzers.',
    deleteCard: {
      what: `${what}${guestLoss}${await guestLinkLoss(stores, listId)}`,
      confirm: async () => {
        if (!(await bring.deleteList(listId))) {
          return {
            result: 'Löschen fehlgeschlagen',
            isError: true,
            summary: `✗ nicht gelöscht: ${what}`,
          }
        }
        const summary = `✓ gelöscht: ${what}`
        const undo = () => bring.restore(snapshot)
        return {
          result: `Gelöscht: ${what}.`,
          summary,
          undo,
          changes: [{ summary, undo }],
          changed: [{ id: listId, page: pageOf(listId), removed: true }],
        }
      },
    },
  }
}

/**
 * Steht an beiden Werkzeugen, die eintragen. Früher lehnte Claude hier ab und
 * löschte beim Aufräumen sogar fremde Zusagen, ohne sie wieder eintragen zu
 * wollen (14.12.2026, „Hot pot“). Die Liste ist mit Absicht offen.
 */
const FOR_ANYONE =
  'Die Mitbringliste läuft auf Vertrauensbasis: jeder darf für jeden eintragen und ändern. Sagt ' +
  'der Nutzer, dass jemand anderes etwas mitbringt („Sam bringt Salat mit“), trag es für diesen ' +
  'Teilnehmer ein, mit dem Namen aus read_bring_list. Was jemand mitbringt, gehört als Anteil ' +
  'mit Notiz zu seiner Person, nicht in die Notiz für alle. Räumst du auf, indem du Sachen ' +
  'zusammenlegst, trag die Zusagen der anderen erst auf der neuen Sache ein, dann lösch die alte.'

const LIST_ID = {
  type: 'string',
  description: 'ID der Mitbringliste aus der Übersicht. Passen mehrere auf das Gesagte, frag nach.',
}
const THING_ID = { type: 'string', description: 'ID aus read_bring_list' }
const THING_IDS = {
  type: 'array',
  items: { type: 'string' },
  description: 'IDs aus read_bring_list',
}

export const bringTools = (stores: Stores): AssistantTool[] => [
  {
    name: 'read_bring_list',
    description:
      'Zeigt eine Mitbringliste: was noch fehlt, was vollständig zugesagt ist und wer was ' +
      'mitbringt, je Sache mit ID, Mengen und Notizen, dazu die Notiz zur Liste. Nutze es für Fragen danach und bevor du ' +
      'etwas einträgst, änderst oder löschst.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: LIST_ID,
      },
      required: ['list_id'],
    },
    execute: (input) => onList(stores, input, readList),
  },
  {
    name: 'add_bring_things',
    description:
      'Setzt Sachen auf eine Mitbringliste (was für einen Anlass gebraucht wird und wer was ' +
      'mitbringt). Ohne i_bring und brought_by fehlt die Sache noch; mit i_bring bringt sie der ' +
      'Nutzer selbst mit („ich bringe zwei Kisten Wasser zum Grillen mit“), mit brought_by ein ' +
      'anderer Teilnehmer. Lies die Liste vorher mit read_bring_list: steht die Sache schon da, ' +
      `auch unter ähnlichem Namen, nimm set_bring_shares oder update_bring_things. ${FOR_ANYONE}`,
    input_schema: {
      type: 'object',
      properties: {
        list_id: LIST_ID,
        things: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Wie gesagt, nur ohne Zahl: „Kisten Wasser“' },
              quantity: { type: 'integer', minimum: 1, description: 'Menge, Standard 1' },
              i_bring: {
                type: 'boolean',
                description: 'true, wenn der Nutzer selbst sie mitbringt',
              },
              brought_by: {
                type: 'string',
                description:
                  'Name des Teilnehmers, der sie mitbringt, wie in read_bring_list; leer = niemand ' +
                  'oder der Nutzer selbst (dann i_bring)',
              },
              note: {
                type: 'string',
                description:
                  'Notiz dazu, z. B. „vegan“; optional. Mit i_bring oder brought_by steht sie am ' +
                  'Anteil dieser Person',
              },
            },
            required: ['name'],
          },
        },
      },
      required: ['list_id', 'things'],
    },
    execute: (input) => onList(stores, input, addThings),
  },
  {
    name: 'set_bring_shares',
    description:
      'Ändert, was ein Teilnehmer von Sachen einer Mitbringliste mitbringt: Menge und Notiz zu ' +
      `seinem Anteil. Ohne person ist es der Nutzer, der fragt. ${FOR_ANYONE}`,
    input_schema: {
      type: 'object',
      properties: {
        things: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              thing_id: THING_ID,
              person: {
                type: 'string',
                description:
                  'Name des Teilnehmers wie in read_bring_list; leer = der Nutzer, der fragt',
              },
              count: {
                type: 'integer',
                minimum: 0,
                description:
                  'So viel bringt er insgesamt mit, nicht so viel mehr; 0 = doch nichts. Fehlt es, ' +
                  'bleibt die Menge.',
              },
              note: { type: 'string', description: 'Notiz zu seinem Anteil; leer löscht sie' },
            },
            required: ['thing_id'],
          },
        },
      },
      required: ['things'],
    },
    execute: (input) => setShares(stores, input),
  },
  {
    name: 'check_my_bring_things',
    description:
      'Hakt unter „Mein Einkauf“ einer Mitbringliste ab, was der Nutzer für den Anlass schon ' +
      'besorgt hat, oder öffnet es mit got: false wieder. Geht nur für Sachen, die er selbst ' +
      'mitbringt.',
    input_schema: {
      type: 'object',
      properties: {
        thing_ids: THING_IDS,
        got: { type: 'boolean', description: 'true = besorgt (Standard), false = wieder offen' },
      },
      required: ['thing_ids'],
    },
    execute: (input) => checkMyThings(stores, input),
  },
  {
    name: 'update_bring_things',
    description:
      'Ändert Sachen einer Mitbringliste für alle: Name, insgesamt gebrauchte Menge, Notiz für ' +
      'alle. Nur die genannten Felder ändern sich. Was ein Teilnehmer mitbringt, ändert ' +
      'set_bring_shares.',
    input_schema: {
      type: 'object',
      properties: {
        things: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              thing_id: THING_ID,
              name: { type: 'string' },
              need: { type: 'integer', minimum: 1, description: 'Insgesamt gebrauchte Menge' },
              note: { type: 'string', description: 'Notiz für alle; leer löscht sie' },
            },
            required: ['thing_id'],
          },
        },
      },
      required: ['things'],
    },
    execute: (input) => updateThings(stores, input),
  },
  {
    name: 'delete_bring_things',
    description:
      'Löscht Sachen ganz von ihrer Mitbringliste, samt allem, was dafür zugesagt ist. Bringt nur ' +
      'einer sie doch nicht mit, ist das set_bring_shares mit count 0. Vor dem Löschen zeigt ' +
      'die App eine Karte mit „Löschen“ und „Abbrechen“; frag darum nicht selbst nach.',
    input_schema: {
      type: 'object',
      properties: { thing_ids: THING_IDS },
      required: ['thing_ids'],
    },
    execute: (input) => deleteThings(stores, input),
  },
  {
    name: 'delete_bring_list',
    description:
      'Löscht eine ganze Mitbringliste mit allem, was darauf steht und zugesagt ist. Vor dem ' +
      'Löschen zeigt die App eine Karte mit „Löschen“ und „Abbrechen“; frag darum nicht selbst nach.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: LIST_ID,
      },
      required: ['list_id'],
    },
    execute: (input) => onList(stores, input, deleteList),
  },
]
