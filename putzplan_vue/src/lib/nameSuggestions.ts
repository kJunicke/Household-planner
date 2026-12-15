import { normalizeCategoryName } from '@/lib/categoryOrder'

/** Höchstens so viele Namensvorschläge unter einem Eingabefeld. */
const MAX_SUGGESTIONS = 5

/**
 * Namensvorschläge beim Tippen: alle bekannten Namen, die die Eingabe
 * enthalten, in der Reihenfolge von `items`, höchstens fünf.
 *
 * Verglichen wird ohne Rand-Leerzeichen und ohne Groß-/Kleinschreibung
 * (`normalizeCategoryName` — dieselbe Regel wie das `trim().toLowerCase()`,
 * das der Einkauf vorher selbst schrieb). Jeder Name kommt nur einmal, in der
 * Schreibweise seines ersten Vorkommens, ohne Rand-Leerzeichen.
 *
 * `exclude` sind Namen, die nicht vorgeschlagen werden — die Add-Zeile einer
 * Kategorie schlägt nicht vor, was dort schon steht.
 */
export const nameSuggestions = (
  query: string,
  items: readonly { name: string }[],
  exclude: readonly { name: string }[] = [],
): string[] => {
  const q = normalizeCategoryName(query)
  if (!q) return []
  const excluded = new Set(exclude.map((i) => normalizeCategoryName(i.name)))
  const seen = new Set<string>()
  const out: string[] = []
  for (const it of items) {
    const name = it.name.trim()
    const lower = normalizeCategoryName(name)
    if (!lower.includes(q) || excluded.has(lower) || seen.has(lower)) continue
    seen.add(lower)
    out.push(name)
    if (out.length >= MAX_SUGGESTIONS) break
  }
  return out
}
