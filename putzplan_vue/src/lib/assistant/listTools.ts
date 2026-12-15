/**
 * Die Werkzeuge des Assistenten für die Einträge von Packlisten und To-do-Listen,
 * samt Beschreibung für Claude, Ausführung und Rücknahme, dazu was die übrigen
 * Listen-Werkzeuge damit teilen. Beide Listenarten teilen denselben
 * Store-Baukasten (`createChecklistStore`), darum gilt jedes Werkzeug für beide;
 * welche gemeint ist, folgt aus der list_id. Listen anlegen, kopieren,
 * umbenennen, ihre Notiz und das Löschen ganzer Listen stehen in
 * `listManagementTools.ts`, die Kategorien in `checklistCategoryTools.ts`.
 *
 * Wortwahl nach dem Glossar: ein Element einer To-do-Liste ist ein
 * **Eintrag**, nie eine Aufgabe (Aufgaben hängen an der Pinnwand).
 *
 * Kategorien hängen in den Stores an der offenen Liste (`currentListId`).
 * Ein Werkzeug öffnet darum die Liste, an der es arbeitet; die App folgt dem
 * Chat ohnehin dorthin.
 */
import type { ChecklistStore } from '@/stores/createChecklistStore'
import type { useShoppingStore } from '@/stores/shoppingStore'
import type { ChecklistItem, ChecklistList } from '@/types/Checklist'
import { categoryKey, normalizeCategoryName } from '@/lib/categoryOrder'
import type { AssistantPage, AssistantTool, Change, ChangedEntry, ToolOutcome } from './tools'
import { askToDelete, error, idList, label, outcomeOf } from './toolKit'
import type { BringToolStore } from './bringTools'
import type { GuestLinkStore } from './guestLinks'

/** Der Teil eines Checklisten-Stores (Packliste, To-do), den die Werkzeuge brauchen. */
export type ChecklistToolStore = Pick<
  ChecklistStore,
  | 'lists'
  | 'items'
  | 'categories'
  | 'currentListId'
  | 'loadLists'
  | 'loadItems'
  | 'loadCategories'
  | 'createList'
  | 'copyList'
  | 'renameList'
  | 'updateNotes'
  | 'deleteList'
  | 'addItem'
  | 'updateItem'
  | 'setItemState'
  | 'togglePacked'
  | 'removeItem'
  | 'restore'
  | 'resetAllUnpacked'
  | 'createCategory'
  | 'renameCategory'
  | 'deleteCategory'
  | 'moveItemToCategory'
>

export interface ListToolStores {
  shopping: Pick<
    ReturnType<typeof useShoppingStore>,
    | 'lists'
    | 'items'
    | 'categories'
    | 'currentListId'
    | 'createList'
    | 'renameList'
    | 'deleteList'
    | 'restoreList'
  >
  packing: ChecklistToolStore
  todo: ChecklistToolStore
  readonly bring: BringToolStore
  /** Die Gastlinks des Haushalts; der einer Liste endet mit ihr, und kein Rückgängig holt ihn zurück. */
  guestLinks: GuestLinkStore
}

type Kind = 'packing' | 'todo'
export const KIND_LABEL: Record<Kind, string> = { packing: 'Packliste', todo: 'To-do-Liste' }

/** Woran die Ansicht eine geänderte Kategorie erkennt, um ihre Kopfzeile aufleuchten zu lassen. */
export const categoryHighlightId = (name: string | null) => `category:${categoryKey(name)}`

export interface Found {
  kind: Kind
  store: ChecklistToolStore
  list: ChecklistList
  page: AssistantPage
}

/** Lädt, was noch keine Ansicht geladen hat: der Chat kann auf jeder Seite offen sein. */
export async function ensureLoaded(store: ChecklistToolStore) {
  if (store.lists.length === 0) await store.loadLists()
  if (store.items.length === 0 && store.lists.length > 0) await store.loadItems()
  if (store.categories.length === 0) await store.loadCategories()
}

export async function findList(stores: ListToolStores, listId: string): Promise<Found | null> {
  for (const kind of ['packing', 'todo'] as const) {
    const store = stores[kind]
    await ensureLoaded(store)
    const list = store.lists.find((l) => l.list_id === listId)
    if (list) return { kind, store, list, page: { area: kind, listId } }
  }
  return null
}

async function findEntry(stores: ListToolStores, entryId: string) {
  for (const kind of ['packing', 'todo'] as const) {
    const store = stores[kind]
    await ensureLoaded(store)
    const entry = store.items.find((i) => i.item_id === entryId)
    const list = entry && store.lists.find((l) => l.list_id === entry.list_id)
    if (entry && list) {
      const page: AssistantPage = { area: kind, listId: list.list_id }
      return { kind, store, list, page, entry }
    }
  }
  return null
}

export const unknownList = (listId: string): ToolOutcome =>
  error(`Unbekannte list_id ${listId} (keine Packliste und keine To-do-Liste)`)

export const sameName = (a: string, b: string) =>
  normalizeCategoryName(a) === normalizeCategoryName(b)

export const categoryRow = (store: ChecklistToolStore, listId: string, name: string) =>
  store.categories.find((c) => c.list_id === listId && sameName(c.name, name))

export const countEntries = (n: number) => (n === 1 ? '1 Eintrag' : `${n} Einträge`)
export const withEntries = (n: number) =>
  n === 0 ? 'ohne Einträge' : n === 1 ? 'mit 1 Eintrag' : `mit ${n} Einträgen`

// ---------------------------------------------------------------------------
// Lesen
// ---------------------------------------------------------------------------

async function readChecklist(stores: ListToolStores, input: Record<string, unknown>) {
  const listId = String(input.list_id ?? '')
  const found = await findList(stores, listId)
  if (!found) return unknownList(listId)
  const { store, list, kind } = found
  const entries = store.items.filter((i) => i.list_id === listId)
  const line = (i: ChecklistItem) => {
    const amount = i.quantity > 1 ? ` ${i.packed_count}/${i.quantity}` : ''
    const category = i.category ? ` [${i.category}]` : ''
    return `- ${i.name}${amount}${category} (id ${i.item_id})`
  }
  const open = entries.filter((i) => !i.packed)
  const done = entries.filter((i) => i.packed)
  const categories = store.categories
    .filter((c) => c.list_id === listId)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((c) => c.name)
  return {
    result: [
      `${KIND_LABEL[kind]} „${list.name}“ (id ${listId})`,
      ...(list.notes ? [`Notiz zur Liste: ${list.notes}`] : []),
      `Kategorien: ${categories.length ? categories.join(', ') : 'keine'}`,
      open.length ? `Offen:\n${open.map(line).join('\n')}` : 'Offen: nichts',
      done.length ? `Erledigt:\n${done.map(line).join('\n')}` : 'Erledigt: nichts',
    ].join('\n'),
  }
}

// ---------------------------------------------------------------------------
// Einträge
// ---------------------------------------------------------------------------

/**
 * Legt die Kategorie an, falls es sie auf der Liste noch nicht gibt, wie beim
 * Speichern von Hand. Gibt den kanonischen Namen zurück und, wenn sie neu ist,
 * die Änderung dazu.
 */
export async function ensureCategory(found: Found, name: string) {
  const { store, list, page } = found
  const existing = categoryRow(store, list.list_id, name)
  if (existing) return { name: existing.name }
  const created = await store.createCategory(name, [], { quiet: true })
  if (!created) return { name: null }
  const change: Change = {
    summary: `✓ neue Kategorie: ${created} (${list.name})`,
    undo: async () => {
      store.currentListId = list.list_id
      await store.deleteCategory(created, { quiet: true })
      return true
    },
  }
  return { name: created, change, changed: { id: categoryHighlightId(created), page } }
}

async function addEntries(stores: ListToolStores, input: Record<string, unknown>) {
  const listId = String(input.list_id ?? '')
  const found = await findList(stores, listId)
  if (!found) return unknownList(listId)
  const { store, list, page } = found
  store.currentListId = listId

  const wanted = Array.isArray(input.entries) ? input.entries : []
  const done: string[] = []
  const failed: string[] = []
  const changes: Change[] = []
  const changed: ChangedEntry[] = []
  for (const raw of wanted as { name?: unknown; quantity?: unknown; category?: unknown }[]) {
    const name = String(raw.name ?? '').trim()
    if (!name) continue
    const quantity = Math.max(1, Math.floor(Number(raw.quantity) || 1))
    if (store.items.some((i) => i.list_id === listId && !i.packed && sameName(i.name, name))) {
      done.push(`${name} (stand schon drauf)`)
      continue
    }
    let category: string | null = null
    const wantedCategory = typeof raw.category === 'string' ? raw.category.trim() : ''
    if (wantedCategory) {
      const ensured = await ensureCategory(found, wantedCategory)
      category = ensured.name
      if (ensured.change) {
        changes.push(ensured.change)
        changed.push(ensured.changed)
      }
    }
    const entry = await store.addItem(name, category, quantity)
    if (!entry) {
      failed.push(name)
      continue
    }
    const id = entry.item_id
    changes.push({
      summary: `✓ ${label(name, quantity)} → ${list.name}`,
      undo: () => store.removeItem(id),
    })
    changed.push({ id, page })
    done.push(label(name, quantity))
  }
  if (done.length === 0 && failed.length === 0) {
    return error('Keine Einträge angegeben')
  }
  return outcomeOf(done, failed, changes, changed, {
    result: `Erledigt auf „${list.name}“: ${done.join(', ')}`,
    summary: `✓ ${done.join(', ')} → ${list.name}`,
    nothing: 'Nichts hinzugefügt.',
    failedSummary: 'nicht hinzugefügt',
  })
}

async function updateEntries(stores: ListToolStores, input: Record<string, unknown>) {
  const wanted = (Array.isArray(input.entries) ? input.entries : []) as {
    entry_id?: unknown
    name?: unknown
    quantity?: unknown
    category?: unknown
  }[]
  const unknown: string[] = []
  const done: string[] = []
  const failed: string[] = []
  const changes: Change[] = []
  const changed: ChangedEntry[] = []
  for (const raw of wanted) {
    const id = String(raw.entry_id ?? '')
    const found = await findEntry(stores, id)
    if (!found) {
      unknown.push(id)
      continue
    }
    const { store, list, entry, page } = found
    store.currentListId = list.list_id
    // Mit dem gepackten Stand: eine kleinere Menge kürzt ihn, die Rücknahme bringt ihn zurück.
    const before = {
      name: entry.name,
      quantity: entry.quantity,
      category: entry.category,
      packed: entry.packed,
      packed_count: entry.packed_count,
    }
    const patch: { name?: string; quantity?: number; category?: string | null } = {}
    const what: string[] = []
    const name = typeof raw.name === 'string' ? raw.name.trim() : ''
    if (name && name !== entry.name) {
      patch.name = name
      what.push(`„${name}“`)
    }
    if (raw.quantity !== undefined) {
      const quantity = Math.max(1, Math.floor(Number(raw.quantity) || 1))
      if (quantity !== entry.quantity) {
        patch.quantity = quantity
        what.push(`×${quantity}`)
      }
    }
    if (typeof raw.category === 'string' || raw.category === null) {
      const wantedCategory = (raw.category ?? '').trim()
      let category: string | null = null
      if (wantedCategory) {
        const ensured = await ensureCategory(found, wantedCategory)
        category = ensured.name
        if (ensured.change) {
          changes.push(ensured.change)
          changed.push(ensured.changed)
        }
      }
      if (category !== entry.category) {
        patch.category = category
        what.push(category ? `Kategorie ${category}` : 'ohne Kategorie')
      }
    }
    if (what.length === 0) {
      done.push(`${entry.name} (unverändert)`)
      continue
    }
    if (!(await store.updateItem(id, patch))) {
      failed.push(entry.name)
      continue
    }
    const line = `${before.name} → ${what.join(', ')}`
    changes.push({
      summary: `✓ geändert: ${line}`,
      undo: () => {
        store.currentListId = list.list_id
        return store.setItemState(id, before)
      },
    })
    changed.push({ id, page })
    done.push(line)
  }
  if (unknown.length && done.length === 0 && failed.length === 0) {
    return error(`Unbekannte entry_ids: ${unknown.join(', ')}`)
  }
  const outcome = outcomeOf(done, failed, changes, changed, {
    result: `Geändert: ${done.join('; ')}`,
    summary: `✓ geändert: ${done.join('; ')}`,
    nothing: 'Nichts geändert.',
    failedSummary: 'nicht geändert',
  })
  if (!unknown.length) return outcome
  return { ...outcome, result: `${outcome.result} Unbekannte entry_ids: ${unknown.join(', ')}` }
}

async function checkEntries(stores: ListToolStores, input: Record<string, unknown>) {
  const done = input.done !== false
  const verb = done ? 'abgehakt' : 'wieder offen'
  const names: string[] = []
  const already: string[] = []
  const unknown: string[] = []
  const failed: string[] = []
  const changes: Change[] = []
  const changed: ChangedEntry[] = []
  for (const id of idList(input.entry_ids)) {
    const found = await findEntry(stores, id)
    if (!found) {
      unknown.push(id)
      continue
    }
    const { store, entry, page } = found
    if (entry.packed === done) {
      already.push(entry.name)
      continue
    }
    if (!(await store.togglePacked(id))) {
      failed.push(entry.name)
      continue
    }
    names.push(entry.name)
    changed.push({ id, page })
    changes.push({
      summary: `✓ ${verb}: ${entry.name}`,
      // Nur zurückschalten, wenn es noch so steht; sonst schaltete es in die falsche Richtung.
      undo: async () => {
        const now = store.items.find((i) => i.item_id === id)
        if (!now) return false
        return now.packed === done ? store.togglePacked(id) : true
      },
    })
  }
  const notes =
    (already.length ? ` Stand schon so: ${already.join(', ')}.` : '') +
    (unknown.length ? ` Unbekannte entry_ids: ${unknown.join(', ')}.` : '')
  if (names.length === 0 && failed.length === 0) {
    return { result: `Nichts geändert.${notes}`, isError: unknown.length > 0 }
  }
  const outcome = outcomeOf(names, failed, changes, changed, {
    result: `${done ? 'Abgehakt' : 'Wieder offen'}: ${names.join(', ')}`,
    summary: `✓ ${verb}: ${names.join(', ')}`,
    nothing: 'Nichts geändert.',
    failedSummary: `nicht ${verb}`,
  })
  return { ...outcome, result: `${outcome.result}${notes}` }
}

/** „Zahnbürste, 2× Handtuch (Urlaub)“ */
const describeEntries = (entries: ChecklistItem[], listName: string) =>
  `${entries.map((e) => label(e.name, e.quantity)).join(', ')} (${listName})`

async function deleteEntries(
  stores: ListToolStores,
  input: Record<string, unknown>,
): Promise<ToolOutcome> {
  const ids = idList(input.entry_ids)
  const found = await Promise.all(ids.map((id) => findEntry(stores, id)))
  const unknown = ids.filter((_, n) => !found[n])
  if (unknown.length) return error(`Unbekannte entry_ids: ${unknown.join(', ')}`)
  // Der Stand von jetzt: was die Karte nennt, wird gelöscht und zurückgeholt.
  const targets = found.map((f) => ({ ...f!, entry: { ...f!.entry } }))
  if (targets.length === 0) return error('Keine Einträge angegeben')
  const byList = new Map<string, typeof targets>()
  for (const t of targets) byList.set(t.list.list_id, [...(byList.get(t.list.list_id) ?? []), t])
  const what = [...byList.values()]
    .map((ts) =>
      describeEntries(
        ts.map((t) => t.entry),
        ts[0]!.list.name,
      ),
    )
    .join('; ')

  return askToDelete(what, async () => {
    const done: string[] = []
    const failed: string[] = []
    const changes: Change[] = []
    for (const { store, entry, list } of targets) {
      if (!(await store.removeItem(entry.item_id))) {
        failed.push(entry.name)
        continue
      }
      const line = describeEntries([entry], list.name)
      done.push(line)
      changes.push({
        summary: `✓ gelöscht: ${line}`,
        undo: () => store.restore({ items: [entry] }),
      })
    }
    return outcomeOf(done, failed, changes, [], {
      result: `Gelöscht: ${done.join('; ')}`,
      summary: `✓ gelöscht: ${done.join('; ')}`,
      nothing: 'Nichts gelöscht.',
      failedSummary: 'nicht gelöscht',
    })
  })
}

/**
 * „Alle zurücksetzen“ wie in der Liste von Hand: jeder Eintrag offen, nichts
 * gepackt. Die Rücknahme hakt genau die Einträge wieder ab, die vorher
 * abgehakt oder angefangen waren, mit ihrem gepackten Stand; was seither
 * dazukam, bleibt, wie es ist.
 */
async function resetChecklist(stores: ListToolStores, input: Record<string, unknown>) {
  const listId = String(input.list_id ?? '')
  const found = await findList(stores, listId)
  if (!found) return unknownList(listId)
  const { store, list, page } = found
  const checked = store.items
    .filter((i) => i.list_id === listId && (i.packed || i.packed_count > 0))
    .map((i) => ({ id: i.item_id, packed: i.packed, packed_count: i.packed_count }))
  if (checked.length === 0) {
    return { result: `Auf „${list.name}“ ist nichts abgehakt; nichts zurückgesetzt.` }
  }
  if (!(await store.resetAllUnpacked(listId, { quiet: true }))) {
    return {
      ...error('Zurücksetzen fehlgeschlagen'),
      summary: `✗ nicht zurückgesetzt: ${list.name}`,
    }
  }
  const summary = `✓ zurückgesetzt: ${list.name} (${countEntries(checked.length)} wieder offen)`
  const undo = async () => {
    let ok = true
    for (const { id, ...state } of checked) ok = (await store.setItemState(id, state)) && ok
    return ok
  }
  return {
    result: `Alle Einträge auf „${list.name}“ sind wieder offen (${countEntries(checked.length)} waren abgehakt oder angefangen).`,
    summary,
    undo,
    changes: [{ summary, undo }],
    changed: checked.map(({ id }) => ({ id, page })),
  }
}

export const checklistTools = (stores: ListToolStores): AssistantTool[] => [
  {
    name: 'read_checklist',
    description:
      'Zeigt, was auf einer Packliste oder To-do-Liste steht: offene und erledigte Einträge je ' +
      'mit ID, Menge und Kategorie, dazu die Kategorien und die Notiz zur Liste. Nutze es für ' +
      'Fragen nach dem Inhalt und bevor du Einträge änderst, abhakst oder löschst.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: { type: 'string', description: 'ID der Packliste oder To-do-Liste' },
      },
      required: ['list_id'],
    },
    execute: (input) => readChecklist(stores, input),
  },
  {
    name: 'add_checklist_entries',
    description:
      'Setzt Einträge auf eine Packliste oder To-do-Liste. Ein offener Eintrag gleichen Namens ' +
      'bleibt, wie er ist. Eine genannte Kategorie, die es auf der Liste noch nicht gibt, wird ' +
      'angelegt.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: {
          type: 'string',
          description:
            'ID der Liste aus der Übersicht. Ist nicht klar, welche Liste gemeint ist, frag nach.',
        },
        entries: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string', description: 'Name des Eintrags, kurz' },
              quantity: { type: 'integer', minimum: 1, description: 'Menge, Standard 1' },
              category: { type: 'string', description: 'Kategorie, optional' },
            },
            required: ['name'],
          },
        },
      },
      required: ['list_id', 'entries'],
    },
    execute: (input) => addEntries(stores, input),
  },
  {
    name: 'update_checklist_entries',
    description:
      'Ändert Einträge auf Packlisten oder To-do-Listen: Name, Menge oder Kategorie (einsortieren; ' +
      'leere Kategorie = ohne Kategorie). Nur die genannten Felder ändern sich. Eine neue ' +
      'Kategorie wird angelegt. Eine Kategorie umbenennen ist etwas anderes: dafür ' +
      'rename_checklist_category, die Einträge ziehen dort von selbst mit.',
    input_schema: {
      type: 'object',
      properties: {
        entries: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              entry_id: { type: 'string', description: 'ID aus read_checklist' },
              name: { type: 'string' },
              quantity: { type: 'integer', minimum: 1 },
              category: { type: 'string' },
            },
            required: ['entry_id'],
          },
        },
      },
      required: ['entries'],
    },
    execute: (input) => updateEntries(stores, input),
  },
  {
    name: 'check_checklist_entries',
    description:
      'Hakt Einträge auf Packlisten oder To-do-Listen ab (erledigt, gepackt), oder mit done: false ' +
      'öffnet es sie wieder. Nicht für Einkaufslisten (dafür mark_shopping_items_purchased).',
    input_schema: {
      type: 'object',
      properties: {
        entry_ids: {
          type: 'array',
          items: { type: 'string' },
          description:
            'IDs aus read_checklist. Passt der Name auf mehrere Einträge verschiedener Listen, ' +
            'frag nach.',
        },
        done: { type: 'boolean', description: 'true = abhaken (Standard), false = wieder öffnen' },
      },
      required: ['entry_ids'],
    },
    execute: (input) => checkEntries(stores, input),
  },
  {
    name: 'reset_checklist',
    description:
      'Setzt eine ganze Packliste oder To-do-Liste zurück („alle zurücksetzen“, „alles wieder ' +
      'auspacken“): jeder Eintrag wird wieder offen, nichts bleibt gepackt. Die Einträge bleiben ' +
      'auf der Liste.',
    input_schema: {
      type: 'object',
      properties: { list_id: { type: 'string', description: 'ID der Liste aus der Übersicht' } },
      required: ['list_id'],
    },
    execute: (input) => resetChecklist(stores, input),
  },
  {
    name: 'delete_checklist_entries',
    description:
      'Löscht Einträge ganz von ihrer Packliste oder To-do-Liste. Abhaken ist etwas anderes: dafür ' +
      'check_checklist_entries. Vor dem Löschen zeigt die App eine Karte mit „Löschen“ und ' +
      '„Abbrechen“; frag darum nicht selbst nach und melde das Löschen erst, wenn das Ergebnis ' +
      'es bestätigt.',
    input_schema: {
      type: 'object',
      properties: {
        entry_ids: {
          type: 'array',
          items: { type: 'string' },
          description: 'IDs aus read_checklist',
        },
      },
      required: ['entry_ids'],
    },
    execute: (input) => deleteEntries(stores, input),
  },
]
