/**
 * Die Werkzeuge des Assistenten für die Kategorien von Packlisten und
 * To-do-Listen: anlegen, umbenennen (auch zusammenführen) und löschen, je mit
 * Rücknahme. Eine Kategorie hängt im Store an der offenen Liste; ein Werkzeug
 * öffnet darum die Liste, an der es arbeitet.
 */
import type { AssistantTool, ToolOutcome } from './tools'
import { askToDelete, error } from './toolKit'
import {
  categoryHighlightId,
  categoryRow,
  countEntries,
  ensureCategory,
  findList,
  sameName,
  unknownList,
  withEntries,
  type ListToolStores,
} from './listTools'

// ---------------------------------------------------------------------------
// Kategorien
// ---------------------------------------------------------------------------

/** Liste und Kategorie zu einer Eingabe mit list_id und category; die Liste wird die offene. */
async function findCategory(stores: ListToolStores, input: Record<string, unknown>) {
  const listId = String(input.list_id ?? '')
  const found = await findList(stores, listId)
  if (!found) return { error: unknownList(listId) }
  const name = String(input.category ?? '').trim()
  const row = categoryRow(found.store, listId, name)
  if (!row) {
    return {
      error: error(`Die Liste „${found.list.name}“ hat keine Kategorie ${name}`),
    }
  }
  found.store.currentListId = listId
  const entries = found.store.items
    .filter((i) => i.list_id === listId && i.category !== null && sameName(i.category, row.name))
    .map((i) => ({ ...i }))
  return { found, row: { ...row }, entries }
}

async function createCategory(stores: ListToolStores, input: Record<string, unknown>) {
  const listId = String(input.list_id ?? '')
  const found = await findList(stores, listId)
  if (!found) return unknownList(listId)
  const name = String(input.name ?? '').trim()
  if (!name) return error('Kein Name angegeben')
  found.store.currentListId = listId
  const ensured = await ensureCategory(found, name)
  if (!ensured.name) {
    return { ...error('Anlegen fehlgeschlagen'), summary: `✗ nicht angelegt: ${name}` }
  }
  if (!ensured.change) {
    return { result: `Die Kategorie ${ensured.name} gibt es schon auf „${found.list.name}“.` }
  }
  return {
    result: `Kategorie ${ensured.name} auf „${found.list.name}“ angelegt.`,
    summary: ensured.change.summary,
    undo: ensured.change.undo,
    changes: [ensured.change],
    changed: [ensured.changed],
  }
}

async function renameCategory(stores: ListToolStores, input: Record<string, unknown>) {
  const target = await findCategory(stores, input)
  if (target.error) return target.error
  const { found, row, entries } = target
  const { store, list, page } = found
  const newName = String(input.new_name ?? '').trim()
  if (!newName) return error('Kein neuer Name angegeben')
  const merged = store.categories.find(
    (c) =>
      c.list_id === list.list_id && sameName(c.name, newName) && c.category_id !== row.category_id,
  )
  const finalName = merged?.name ?? newName
  await store.renameCategory(row.name, newName, { quiet: true })
  const summary = `✓ Kategorie ${merged ? 'zusammengeführt' : 'umbenannt'}: ${row.name} → ${finalName} (${list.name})`
  const undo = async () => {
    store.currentListId = list.list_id
    if (!merged) {
      await store.renameCategory(finalName, row.name, { quiet: true })
      return true
    }
    // Zusammengeführt: die alte Kategorie zurückholen und ihre Einträge wieder einsortieren.
    if (!(await store.restore({ categories: [row] }))) return false
    for (const entry of entries) await store.moveItemToCategory(entry.item_id, row.name)
    return true
  }
  return {
    result: merged
      ? `Kategorie ${row.name} mit ${finalName} zusammengeführt.`
      : `Kategorie ${row.name} heißt jetzt ${finalName}.`,
    summary,
    undo,
    changes: [{ summary, undo }],
    changed: [{ id: categoryHighlightId(finalName), page }],
  }
}

async function deleteCategory(
  stores: ListToolStores,
  input: Record<string, unknown>,
): Promise<ToolOutcome> {
  const target = await findCategory(stores, input)
  if (target.error) return target.error
  const { found, row, entries } = target
  const { store, list } = found
  const withItems = input.with_entries === true
  const where = `Kategorie ${row.name} (${list.name})`
  const what = withItems
    ? entries.length
      ? `${where} ${withEntries(entries.length)}: ${entries.map((e) => e.name).join(', ')}`
      : where
    : entries.length
      ? `${where}; ${countEntries(entries.length)} ${entries.length === 1 ? 'bleibt' : 'bleiben'} ohne Kategorie`
      : where
  return askToDelete(what, async () => {
    store.currentListId = list.list_id
    await store.deleteCategory(row.name, { withItems, quiet: true })
    const summary = `✓ Kategorie gelöscht: ${row.name} (${list.name})`
    const undo = async () => {
      store.currentListId = list.list_id
      if (withItems) return store.restore({ categories: [row], items: entries })
      if (!(await store.restore({ categories: [row] }))) return false
      for (const entry of entries) await store.moveItemToCategory(entry.item_id, row.name)
      return true
    }
    // Ohne den Zusatz erfand Claude Einträge, die aus der leeren Kategorie gefallen seien.
    const empty = entries.length === 0 ? ' Sie war leer; kein Eintrag hat sich geändert.' : ''
    return {
      result: `Gelöscht: ${what}.${empty}`,
      summary,
      undo,
      changes: [{ summary, undo }],
    }
  })
}

export const checklistCategoryTools = (stores: ListToolStores): AssistantTool[] => [
  {
    name: 'create_checklist_category',
    description: 'Legt auf einer Packliste oder To-do-Liste eine leere Kategorie an.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: { type: 'string' },
        name: { type: 'string', description: 'Name der Kategorie' },
      },
      required: ['list_id', 'name'],
    },
    execute: (input) => createCategory(stores, input),
  },
  {
    name: 'rename_checklist_category',
    description:
      'Benennt eine Kategorie einer Packliste oder To-do-Liste um („benenn die Kategorie X in Y ' +
      'um“), ihre Einträge ziehen von selbst mit; verschiebe sie nicht vorher. Gibt es den neuen ' +
      'Namen schon, werden beide zusammengeführt.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: { type: 'string' },
        category: { type: 'string', description: 'Bisheriger Name, wie in read_checklist' },
        new_name: { type: 'string' },
      },
      required: ['list_id', 'category', 'new_name'],
    },
    execute: (input) => renameCategory(stores, input),
  },
  {
    name: 'delete_checklist_category',
    description:
      'Löscht eine Kategorie einer Packliste oder To-do-Liste. Ihre Einträge bleiben ohne ' +
      'Kategorie stehen, außer with_entries ist true: dann gehen sie mit. Vor dem Löschen zeigt ' +
      'die App eine Karte mit „Löschen“ und „Abbrechen“; frag darum nicht selbst nach.',
    input_schema: {
      type: 'object',
      properties: {
        list_id: { type: 'string' },
        category: { type: 'string', description: 'Name, wie in read_checklist' },
        with_entries: {
          type: 'boolean',
          description: 'Nur true, wenn der Nutzer ausdrücklich auch die Einträge löschen will',
        },
      },
      required: ['list_id', 'category'],
    },
    execute: (input) => deleteCategory(stores, input),
  },
]
