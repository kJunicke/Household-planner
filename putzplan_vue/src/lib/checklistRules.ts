// Reine Regeln der Checkliste (Packliste, To-do): Stepper, Mengenänderung und
// das Übernehmen einer Kategorie aus einer anderen Liste. Herausgelöst aus
// `createChecklistStore`, damit sie sich ohne Supabase und ohne Pinia prüfen
// lassen; der Store schreibt, was diese Funktionen ausrechnen.

import type { ChecklistItem, ChecklistList } from '@/types/Checklist'
import type { ImportSource } from '@/types/CategoryImport'
import { normalizeCategoryName } from './categoryOrder'

type StepperState = Pick<ChecklistItem, 'packed_count' | 'quantity' | 'packed'>
type StepperPatch = Pick<ChecklistItem, 'packed_count' | 'packed'>

/** Stepper [＋]: +1 progress; hitting full auto-marks done (never demotes). null = schon voll. */
export function incrementPatch(item: StepperState): StepperPatch | null {
  if (item.packed_count >= item.quantity) return null
  const packed_count = item.packed_count + 1
  const packed = packed_count >= item.quantity ? true : item.packed
  return { packed_count, packed }
}

/** Stepper [–]: -1 progress; dropping below full takes "done" back. null = schon bei null. */
export function decrementPatch(item: StepperState): StepperPatch | null {
  if (item.packed_count <= 0) return null
  const packed_count = item.packed_count - 1
  // After a decrement the count is always below quantity → no longer done.
  return { packed_count, packed: false }
}

/**
 * Neue Menge aus dem Bearbeiten-Dialog: ganzzahlig, mindestens 1. Liegt der
 * gepackte Stand darüber, wird er auf die neue Menge gekappt.
 */
export function quantityPatch(
  item: Pick<ChecklistItem, 'packed_count'>,
  quantity: number,
): Pick<ChecklistItem, 'quantity'> & Partial<Pick<ChecklistItem, 'packed_count'>> {
  const qty = Math.max(1, Math.floor(quantity) || 1)
  const next: Pick<ChecklistItem, 'quantity'> & Partial<Pick<ChecklistItem, 'packed_count'>> = {
    quantity: qty,
  }
  if (item.packed_count > qty) next.packed_count = qty
  return next
}

/**
 * Fremde Listen, die Einträge mit diesem Kategorienamen haben. Neueste
 * Liste zuerst.
 */
export function importSources(
  items: readonly ChecklistItem[],
  lists: readonly ChecklistList[],
  currentListId: string | null,
  name: string,
): ImportSource[] {
  const key = normalizeCategoryName(name)
  if (!key) return []

  const listById = new Map(lists.map((l) => [l.list_id, l]))
  const counts = new Map<string, number>()

  for (const item of items) {
    if (item.list_id === currentListId) continue
    if (normalizeCategoryName(item.category ?? '') !== key) continue
    if (!listById.has(item.list_id)) continue
    counts.set(item.list_id, (counts.get(item.list_id) ?? 0) + 1)
  }

  return [...counts.entries()]
    .filter(([, count]) => count > 0)
    .map(([listId, count]) => ({ listId, listName: listById.get(listId)!.name, count }))
    .sort((a, b) =>
      listById.get(b.listId)!.created_at.localeCompare(listById.get(a.listId)!.created_at),
    )
}

/** Eine neue Zeile für `*_items`, wie sie das Übernehmen einfügt. */
export interface ImportRow {
  list_id: string
  name: string
  category: string | null
  quantity: number
  packed_count: number
  packed: boolean
  created_by: string
}

/**
 * Zeilen für das Übernehmen einer Kategorie in die Zielliste: Name und Menge
 * aus der Quelle, `label` als Kategorie, nichts gepackt. Exact name dupes
 * (case-insensitive, trimmed) already in the target category are skipped —
 * die Zielkategorie ist die angefragte (`requestedLabel`), nicht ihre
 * kanonische Schreibweise.
 */
export function importRows(opts: {
  source: readonly ChecklistItem[]
  targetItems: readonly ChecklistItem[]
  requestedLabel: string
  label: string | null
  listId: string
  createdBy: string
}): ImportRow[] {
  const { source, targetItems, requestedLabel, label, listId, createdBy } = opts
  const existingNames = new Set(
    targetItems
      .filter(
        (i) => normalizeCategoryName(i.category ?? '') === normalizeCategoryName(requestedLabel),
      )
      .map((i) => normalizeCategoryName(i.name)),
  )

  return source
    .filter((i) => !existingNames.has(normalizeCategoryName(i.name)))
    .map((i) => ({
      list_id: listId,
      name: i.name,
      category: label,
      quantity: i.quantity,
      packed_count: 0,
      packed: false,
      created_by: createdBy,
    }))
}
