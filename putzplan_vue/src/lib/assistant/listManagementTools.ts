/**
 * Die Werkzeuge des Assistenten für ganze Listen: anlegen (jede Art, auch
 * Einkaufslisten und Mitbringlisten), eine Packliste oder To-do-Liste kopieren,
 * umbenennen, die Notiz zur Liste setzen (auch bei Mitbringlisten) und ganze
 * Packlisten, To-do-Listen und Einkaufslisten löschen, je mit Rücknahme.
 * Die Einträge stehen in `listTools.ts`.
 */
import type { AssistantTool, ToolOutcome } from './tools'
import { askToDelete, error } from './toolKit'
import { guestLinkLoss } from './guestLinks'
import {
  ensureLoaded,
  findList,
  KIND_LABEL,
  unknownList,
  withEntries,
  type ListToolStores,
} from './listTools'

// ---------------------------------------------------------------------------
// Listen
// ---------------------------------------------------------------------------

const NEW_KIND = {
  einkauf: { area: 'shopping', label: 'Einkaufsliste' },
  packliste: { area: 'packing', label: 'Packliste' },
  todo: { area: 'todo', label: 'To-do-Liste' },
  mitbringliste: { area: 'bring', label: 'Mitbringliste' },
} as const

async function createList(stores: ListToolStores, input: Record<string, unknown>) {
  const kind = NEW_KIND[String(input.kind) as keyof typeof NEW_KIND]
  if (!kind) return error(`Unbekannte Listenart ${String(input.kind)}`)
  const name = String(input.name ?? '').trim()
  if (!name) return error('Kein Name angegeben')
  const created = await stores[kind.area].createList(name)
  if (!created) {
    return { ...error('Anlegen fehlgeschlagen'), summary: `✗ nicht angelegt: ${name}` }
  }
  const listId = created.list_id
  const summary = `✓ neue ${kind.label}: ${name}`
  // Was seither auf der Liste steht, geht mit ihr.
  const undo = () =>
    kind.area === 'packing' || kind.area === 'todo'
      ? stores[kind.area].deleteList(listId, { quiet: true })
      : stores[kind.area].deleteList(listId)
  return {
    // Ab der nächsten Frage steht sie in der Übersicht; ohne den Hinweis hielt
    // Claude sie dort für eine schon vorher vorhandene Liste (im Browser beobachtet).
    result: `${kind.label} „${name}“ neu angelegt (id ${listId}). Ab der nächsten Frage steht sie auch in der Übersicht, als diese Liste.`,
    summary,
    undo,
    changes: [{ summary, undo }],
    changed: [{ id: listId, page: { area: kind.area, listId } }],
  }
}

/**
 * Kopiert eine Packliste oder To-do-Liste wie „Liste kopieren“ von Hand: Kategorien
 * und Einträge kommen mit, alles offen. Die Rücknahme löscht die Kopie wieder.
 */
async function copyChecklist(stores: ListToolStores, input: Record<string, unknown>) {
  const listId = String(input.list_id ?? '')
  const found = await findList(stores, listId)
  if (!found) return unknownList(listId)
  const name = String(input.name ?? '').trim()
  if (!name) return error('Kein Name angegeben')
  const { store, list, kind } = found
  const copy = await store.copyList(listId, name, { quiet: true })
  if (!copy) {
    return {
      ...error('Kopieren fehlgeschlagen'),
      summary: `✗ nicht kopiert: ${list.name}`,
    }
  }
  const copyId = copy.list_id
  const summary = `✓ kopiert: ${list.name} → ${name}`
  const undo = () => store.deleteList(copyId, { quiet: true })
  return {
    result: `${KIND_LABEL[kind]} „${list.name}“ kopiert als „${name}“ (id ${copyId}). Ab der nächsten Frage steht sie auch in der Übersicht, als diese Liste.`,
    summary,
    undo,
    changes: [{ summary, undo }],
    changed: [{ id: copyId, page: { area: kind, listId: copyId } }],
  }
}

/** Eine Liste jeder Art, für das Umbenennen. */
function findAnyList(stores: ListToolStores, listId: string) {
  for (const area of ['shopping', 'bring'] as const) {
    const list = stores[area].lists.find((l) => l.list_id === listId)
    if (list) {
      return {
        name: list.name,
        area,
        rename: (name: string) => stores[area].renameList(listId, name),
      }
    }
  }
  for (const kind of ['packing', 'todo'] as const) {
    const list = stores[kind].lists.find((l) => l.list_id === listId)
    if (list) {
      return {
        name: list.name,
        area: kind,
        rename: (name: string) => stores[kind].renameList(listId, name, { quiet: true }),
      }
    }
  }
  return null
}

async function renameList(stores: ListToolStores, input: Record<string, unknown>) {
  const listId = String(input.list_id ?? '')
  await Promise.all([ensureLoaded(stores.packing), ensureLoaded(stores.todo)])
  const list = findAnyList(stores, listId)
  if (!list) return error(`Unbekannte list_id ${listId}`)
  const name = String(input.name ?? '').trim()
  if (!name) return error('Kein Name angegeben')
  const before = list.name
  if (!(await list.rename(name))) {
    return {
      ...error('Umbenennen fehlgeschlagen'),
      summary: `✗ nicht umbenannt: ${before}`,
    }
  }
  const summary = `✓ umbenannt: ${before} → ${name}`
  const undo = () => list.rename(before)
  return {
    result: `Umbenannt: „${before}“ heißt jetzt „${name}“.`,
    summary,
    undo,
    changes: [{ summary, undo }],
    changed: [{ id: listId, page: { area: list.area, listId } }],
  }
}

async function setListNote(stores: ListToolStores, input: Record<string, unknown>) {
  const listId = String(input.list_id ?? '')
  const bringList = stores.bring.lists.find((l) => l.list_id === listId)
  const found = bringList
    ? { store: stores.bring, list: bringList, page: { area: 'bring', listId } as const }
    : await findList(stores, listId)
  if (!found) return unknownList(listId)
  const { store, list, page } = found
  const before = list.notes ?? ''
  const note = String(input.note ?? '')
  if (!(await store.updateNotes(listId, note))) {
    return {
      ...error('Speichern fehlgeschlagen'),
      summary: '✗ Notiz nicht gespeichert',
    }
  }
  const summary = `✓ Notiz zur Liste ${list.name}`
  const undo = () => store.updateNotes(listId, before)
  return {
    result: `Notiz zur Liste „${list.name}“ gespeichert.`,
    summary,
    undo,
    changes: [{ summary, undo }],
    changed: [{ id: listId, page }],
  }
}

async function deleteChecklist(
  stores: ListToolStores,
  input: Record<string, unknown>,
): Promise<ToolOutcome> {
  const listId = String(input.list_id ?? '')
  const found = await findList(stores, listId)
  if (!found) return unknownList(listId)
  const { store, kind } = found
  // Der Stand von jetzt, zum Zurückholen mit denselben IDs.
  const list = { ...found.list }
  const categories = store.categories.filter((c) => c.list_id === listId).map((c) => ({ ...c }))
  const entries = store.items.filter((i) => i.list_id === listId).map((i) => ({ ...i }))
  const what = `${KIND_LABEL[kind]} „${list.name}“ ${withEntries(entries.length)}`
  return askToDelete(`${what}${await guestLinkLoss(stores, listId)}`, async () => {
    if (!(await store.deleteList(listId, { quiet: true }))) {
      return {
        ...error('Löschen fehlgeschlagen'),
        summary: `✗ nicht gelöscht: ${what}`,
      }
    }
    const summary = `✓ gelöscht: ${what}`
    const undo = () => store.restore({ list, categories, items: entries })
    return { result: `Gelöscht: ${what}.`, summary, undo, changes: [{ summary, undo }] }
  })
}

/** „mit 2 offenen und 1 gekauften Artikel“ */
function withArticles(open: number, bought: number) {
  const counts = [...(open ? [`${open} offenen`] : []), ...(bought ? [`${bought} gekauften`] : [])]
  if (counts.length === 0) return 'ohne Artikel'
  const last = bought || open
  return `mit ${counts.join(' und ')} ${last === 1 ? 'Artikel' : 'Artikeln'}`
}

/**
 * Löscht eine ganze Einkaufsliste erst nach der Karte. Die Rücknahme holt sie
 * mit denselben IDs zurück, samt Kategorien und Artikeln mit ihrer
 * Kaufhistorie; nur ein Gastlink kommt nicht wieder, das sagt die Karte.
 */
async function deleteShoppingList(
  stores: ListToolStores,
  input: Record<string, unknown>,
): Promise<ToolOutcome> {
  const listId = String(input.list_id ?? '')
  const { shopping } = stores
  const found = shopping.lists.find((l) => l.list_id === listId)
  if (!found) return error(`Unbekannte list_id ${listId} (keine Einkaufsliste)`)
  // Der Stand von jetzt, zum Zurückholen.
  const list = { ...found }
  const categories = shopping.categories.filter((c) => c.list_id === listId).map((c) => ({ ...c }))
  const items = shopping.items.filter((i) => i.list_id === listId).map((i) => ({ ...i }))
  const bought = items.filter((i) => i.purchased).length
  const what = `Einkaufsliste „${list.name}“ ${withArticles(items.length - bought, bought)}`
  return askToDelete(`${what}${await guestLinkLoss(stores, listId)}`, async () => {
    if (!(await shopping.deleteList(listId))) {
      return {
        ...error('Löschen fehlgeschlagen'),
        summary: `✗ nicht gelöscht: ${what}`,
      }
    }
    const summary = `✓ gelöscht: ${what}`
    const undo = () => shopping.restoreList({ list, categories, items })
    return { result: `Gelöscht: ${what}.`, summary, undo, changes: [{ summary, undo }] }
  })
}

export const listManagementTools = (stores: ListToolStores): AssistantTool[] => [
  {
    name: 'create_list',
    description:
      'Legt eine neue Liste an: Einkaufsliste, Packliste, To-do-Liste oder Mitbringliste (wer bringt ' +
      'was zu einem Anlass mit).',
    input_schema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: Object.keys(NEW_KIND) },
        name: { type: 'string', description: 'Name der Liste' },
      },
      required: ['kind', 'name'],
    },
    execute: (input) => createList(stores, input),
  },
  {
    name: 'copy_checklist',
    description:
      'Kopiert eine Packliste oder To-do-Liste unter neuem Namen, mit Kategorien und Einträgen, ' +
      'alle offen (z. B. „mach aus der Zelten-Liste eine Kopie für den Sommer“).',
    input_schema: {
      type: 'object',
      properties: {
        list_id: { type: 'string', description: 'ID der Liste, die kopiert wird' },
        name: { type: 'string', description: 'Name der Kopie' },
      },
      required: ['list_id', 'name'],
    },
    execute: (input) => copyChecklist(stores, input),
  },
  {
    name: 'rename_list',
    description: 'Benennt eine Liste um: Einkaufsliste, Packliste, To-do-Liste oder Mitbringliste.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: { type: 'string', description: 'ID der Liste aus der Übersicht' },
        name: { type: 'string', description: 'Neuer Name' },
      },
      required: ['list_id', 'name'],
    },
    execute: (input) => renameList(stores, input),
  },
  {
    name: 'set_list_note',
    description:
      'Ersetzt das Notizfeld einer Packliste, To-do-Liste oder Mitbringliste (die Notiz zur Liste, ' +
      'nicht die Seite Notizen). Zum Ergänzen erst mit read_checklist oder read_bring_list den ' +
      'bisherigen Text holen.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: { type: 'string', description: 'ID der Liste aus der Übersicht' },
        note: { type: 'string', description: 'Der ganze neue Text; leer löscht die Notiz' },
      },
      required: ['list_id', 'note'],
    },
    execute: (input) => setListNote(stores, input),
  },
  {
    name: 'delete_checklist',
    description:
      'Löscht eine ganze Packliste oder To-do-Liste mit allen Einträgen. Vor dem Löschen zeigt ' +
      'die App eine Karte mit „Löschen“ und „Abbrechen“; frag darum nicht selbst nach.',
    input_schema: {
      type: 'object',
      properties: { list_id: { type: 'string', description: 'ID der Liste aus der Übersicht' } },
      required: ['list_id'],
    },
    execute: (input) => deleteChecklist(stores, input),
  },
  {
    name: 'delete_shopping_list',
    description:
      'Löscht eine ganze Einkaufsliste mit allen Artikeln, offenen und gekauften. Vor dem Löschen ' +
      'zeigt die App eine Karte mit „Löschen“ und „Abbrechen“; frag darum nicht selbst nach.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: { type: 'string', description: 'ID der Einkaufsliste aus der Übersicht' },
      },
      required: ['list_id'],
    },
    execute: (input) => deleteShoppingList(stores, input),
  },
]
