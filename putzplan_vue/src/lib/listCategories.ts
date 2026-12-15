// Reine Helfer für die Kategorien der Listen (Einkauf, Packliste, To-do), die
// beide Store-Arten gleich brauchen. Einträge zeigen über den Namen auf ihre
// Kategorie (ADR-0004); verglichen wird deshalb immer mit
// `normalizeCategoryName`.

import type { CategoryRow } from '@/types/CategoryRow'
import { normalizeCategoryName } from './categoryOrder'

/** Was ein Eintrag mitbringen muss, damit er einer Kategorie zugeordnet werden kann. */
interface CategorizedItem {
  list_id: string
  name: string
  category: string | null
}

/**
 * Vorschlag für die Zielkategorie eines Namens: jüngste Verwendung desselben
 * Namens in der aktuellen Liste, sonst in den übrigen Listen des Haushalts,
 * sonst keiner. Was „jüngste" heißt, sagt `recencyOf` — der Einkauf nimmt den
 * letzten Kauf, die Checkliste das Anlegen.
 */
export function suggestCategory<T extends CategorizedItem>(
  items: readonly T[],
  name: string,
  currentListId: string | null,
  recencyOf: (item: T) => string,
): string | null {
  const key = normalizeCategoryName(name)
  if (!key) return null

  const matches = items
    .filter((i) => normalizeCategoryName(i.name) === key && i.category)
    .sort((a, b) => recencyOf(b).localeCompare(recencyOf(a)))

  const inCurrentList = matches.find((i) => i.list_id === currentListId)
  return (inCurrentList ?? matches[0])?.category ?? null
}

/**
 * Je normalisiertem Namen bleibt genau eine Zeile übrig, und die echte Zeile
 * schlägt die optimistische `temp_`-Zeile: Nach einem Realtime-Insert des
 * eigenen Anlegens liegen beide kurz nebeneinander, und die Combobox darf
 * denselben Namen nicht doppelt anbieten. Die Reihenfolge von `sorted` bleibt.
 */
export function preferRealRows<T extends CategoryRow>(sorted: readonly T[]): T[] {
  const byKey = new Map<string, T>()
  for (const row of sorted) {
    const key = normalizeCategoryName(row.name)
    const seen = byKey.get(key)
    if (!seen) {
      byKey.set(key, row)
      continue
    }
    if (seen.category_id.startsWith('temp_') && !row.category_id.startsWith('temp_')) {
      byKey.set(key, row)
    }
  }
  return sorted.filter((row) => byKey.get(normalizeCategoryName(row.name)) === row)
}
