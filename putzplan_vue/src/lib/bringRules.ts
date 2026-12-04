/**
 * Regeln der Mitbringliste (CONTEXT.md § Mitbringliste), rein, ohne Datenbank
 * und Oberfläche. Vergebene Teilnehmernamen prüft `participantNameProblem` in
 * `./potRules`: Töpfe und Mitbringlisten haben dieselbe Namensregel.
 */

import { BRING_COUNT_MAX } from './limits'

/** Was für eine Sache schon zugesagt ist, und ob das reicht. */
export function coverage(
  thing: { need: number },
  shares: readonly { count: number }[],
): { total: number; complete: boolean } {
  const total = shares.reduce((sum, s) => sum + s.count, 0)
  return { total, complete: total >= thing.need }
}

/** Gleicher Name, gleiche Sache: wie der eindeutige Index der Datenbank. */
export function sameThing<T extends { name: string }>(
  things: readonly T[],
  name: string,
): T | undefined {
  const key = name.trim().toLowerCase()
  return things.find((t) => t.name.trim().toLowerCase() === key)
}

/**
 * Der eigene Anteil mit neuer Menge. Wer mehr übernimmt, hat die Sache unter
 * „Mein Einkauf“ wieder offen: das Mehr ist noch nicht besorgt.
 */
export function withCount(
  share: { count: number; got: boolean } | undefined,
  count: number,
): { count: number; got: boolean } {
  const next = Math.min(BRING_COUNT_MAX, Math.max(0, Math.round(count) || 0))
  return { count: next, got: !!share?.got && next <= share.count }
}

/** „Mein Einkauf“: die Sachen, von denen man selbst etwas mitbringt, je mit dem eigenen Anteil. */
export function myShopping<T, S extends { count: number }>(
  things: readonly T[],
  myShare: (thing: T) => S | undefined,
): { thing: T; share: S }[] {
  return things.flatMap((thing) => {
    const share = myShare(thing)
    return share && share.count > 0 ? [{ thing, share }] : []
  })
}

/** Neueste zuerst: was man gerade hinzugefügt hat, steht direkt unter der Eingabe. */
export function sortThings<T extends { thing_id: string; created_at: string }>(
  things: readonly T[],
): T[] {
  return [...things].sort(
    (a, b) =>
      Date.parse(b.created_at) - Date.parse(a.created_at) || (a.thing_id < b.thing_id ? -1 : 1),
  )
}
