/**
 * Reihenfolge der Unteraufgaben eines Zettels: ein Schritt nach oben oder unten
 * im Unteraufgaben-Fenster.
 */
/** Neuer Platz einer Unteraufgabe; so geht er an `taskStore.reorderSubtasks`. */
export interface SubtaskOrderChange {
  task_id: string
  order_index: number
}

/**
 * Verschiebt `taskId` in der schon nach `order_index` sortierten Liste um einen
 * Platz und nummeriert sie von 1 an neu. Zurück kommen nur die Zeilen, deren
 * `order_index` sich ändert — die müssen gespeichert werden.
 */
export function moveSubtask(
  sorted: SubtaskOrderChange[],
  taskId: string,
  step: -1 | 1,
): SubtaskOrderChange[] {
  const from = sorted.findIndex((s) => s.task_id === taskId)
  const to = from + step
  if (from === -1 || to < 0 || to >= sorted.length) return []
  const ids = sorted.map((s) => s.task_id)
  ;[ids[from], ids[to]] = [ids[to]!, ids[from]!]
  const before = new Map(sorted.map((s) => [s.task_id, s.order_index]))
  return ids
    .map((task_id, i) => ({ task_id, order_index: i + 1 }))
    .filter((s) => before.get(s.task_id) !== s.order_index)
}
