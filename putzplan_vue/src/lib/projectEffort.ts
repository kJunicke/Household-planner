/**
 * Punktesummen der Projekte (→ `taskStore.projectEffortTotals`): gezählt wird aus
 * `task_completions`, summiert im Client, weil PostgREST ohne DB-Objekt kein
 * `GROUP BY` kann. Hier steht nur die Rechnung; Abfragen und Blättern im Store.
 */
import type { Task, TaskCompletion } from '@/types/Task'

/** Unteraufgabe → Elternteil, aus den Zeilen mit `parent_task_id`. */
export function parentMapOf(
  rows: readonly Pick<Task, 'task_id' | 'parent_task_id'>[],
): Map<string, string> {
  const parentOf = new Map<string, string>()
  for (const row of rows) {
    if (row.parent_task_id) parentOf.set(row.task_id, row.parent_task_id)
  }
  return parentOf
}

/**
 * Zählt die Punkte der Erledigungen `rows` ihrem Projekt zu, in `totals` hinein
 * (der Store ruft das je Abfrage-Scheibe auf). Erledigungen an Aufgaben, die keine
 * Unteraufgabe sind, zählen nicht.
 */
export function addProjectEffort(
  totals: Record<string, number>,
  parentOf: ReadonlyMap<string, string>,
  rows: readonly Pick<TaskCompletion, 'task_id' | 'effort_override'>[],
): void {
  for (const row of rows) {
    const parentId = parentOf.get(row.task_id)
    if (!parentId) continue
    totals[parentId] = (totals[parentId] ?? 0) + (row.effort_override ?? 0)
  }
}
