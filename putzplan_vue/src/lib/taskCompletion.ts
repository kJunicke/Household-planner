/**
 * Die lokale Seite einer Erledigung: was `completeTask` optimistisch an der Aufgabe
 * und ihren Unteraufgaben ändert, bevor die Edge Function `complete-task` antwortet.
 *
 * Die Regeln hier spiegeln die Edge Function. Wer eine ändert, ändert beide.
 */
import type { Task } from '@/types/Task'
import { isUnrated } from './taskPoints'

/**
 * Die Task-Felder, die eine Erledigung anfasst — und die ein Rückgängig zurückschreibt.
 *
 * `effort` steht hier nur für den gescheiterten Commit (`revert`): beim ersten
 * Bewerten setzt der optimistische Pfad die Standardpunkte mit, und ohne den
 * Schnappschuss bliebe die Aufgabe nach einem Netzfehler lokal bewertet,
 * serverseitig aber unbewertet. **Zurückkleben schreibt `effort` bewusst nicht
 * zurück** (→ `undoCompletion`): zurückgenommen wird die Erledigung, nicht die
 * Bewertung — gefragt wird einmal je Aufgabe.
 */
export type RowSnapshot = Pick<
  Task,
  | 'task_id'
  | 'completed'
  | 'last_completed_at'
  | 'postponed_until'
  | 'assigned_to'
  | 'emphasis_level'
  | 'effort'
>

/** Snapshot der optimistisch veränderten Task-Felder. */
export const snapshotOf = (task: Task): RowSnapshot => ({
  task_id: task.task_id,
  completed: task.completed,
  last_completed_at: task.last_completed_at,
  postponed_until: task.postponed_until,
  assigned_to: task.assigned_to,
  emphasis_level: task.emphasis_level,
  effort: task.effort,
})

/**
 * Wendet eine Erledigung lokal an: ändert `task` und `subtasks` (die Unteraufgaben
 * von `task`) an Ort und Stelle und liefert den Schnappschuss davor — die Aufgabe
 * zuerst, dann jede zurückgesetzte Unteraufgabe. `rated`: das erste Bewerten einer
 * unbewerteten Aufgabe hat `standardPoints` gesetzt.
 *
 * Eine unbewertete Aufgabe ohne `standardPoints` darf hier nicht ankommen; das
 * prüft der Aufrufer vorher.
 */
export function applyCompletion(
  task: Task,
  subtasks: readonly Task[],
  options: { effortOverride?: number; standardPoints?: number; now: string },
): { snapshot: RowSnapshot[]; rated: boolean } {
  const { effortOverride, standardPoints, now } = options
  const snapshot: RowSnapshot[] = [snapshotOf(task)]
  let rated = false

  // Erstes Bewerten: die Standardpunkte gelten ab jetzt — lokal sofort,
  // wie in der Edge Function im selben Schritt.
  if (isUnrated(task) && standardPoints !== undefined) {
    task.effort = standardPoints
    rated = true
  }

  // Spiegelt die Edge Function:
  // - Checklist-Subtask ohne expliziten Override wird abgehakt
  // - sonst: tägliche Aufgaben bleiben ABSICHTLICH nicht abgeschlossen
  const isChecklistSubtask =
    task.parent_task_id !== null &&
    task.subtask_points_mode === 'checklist' &&
    effortOverride === undefined

  if (isChecklistSubtask || task.task_type !== 'daily') {
    task.completed = true
  }
  task.last_completed_at = now
  // Verschiebung ist mit der Erledigung hinfällig (siehe Commit in `completeTask`)
  task.postponed_until = null
  if (!task.assignment_permanent) {
    task.assigned_to = null
  }
  // Überstempeln gilt für EINEN Durchlauf (→ CONTEXT.md, "Überstempeln").
  // Spiegelt die Edge Function: zurückgesetzt wird beim Erledigen,
  // sonst nie — auch bei täglichen Aufgaben. Ausgenommen sind allein
  // Projekte: sie werden nie fertig, ihr Stapel bleibt stehen.
  // Die Regel steht an ZWEI Stellen: hier und in complete-task. Sie
  // greift bewusst nach dem EIGENEN task_type, nicht nach dem
  // Elternknoten — Begründung im Glossar (CONTEXT.md, "Überstempeln").
  // Wer eine ändert, ändert beide.
  if (task.task_type !== 'project') {
    task.emphasis_level = 0
  }

  // Die Edge Function setzt alle Subtasks eines Parents zurück
  if (task.parent_task_id === null && !isChecklistSubtask) {
    for (const subtask of subtasks) {
      snapshot.push(snapshotOf(subtask))
      subtask.completed = false
    }
  }

  return { snapshot, rated }
}

/** Der Rumpf der Anfrage an die Edge Function `complete-task`. */
export interface CompleteTaskRequest {
  taskId: string
  effortOverride?: number
  completionNote?: string
  standardPoints?: number
}

/**
 * Baut den Rumpf für `complete-task`: nur die Felder, die etwas sagen. Eine Notiz
 * aus Leerzeichen fehlt ganz; `standardPoints` geht nur mit, wenn die Erledigung
 * lokal bewertet hat (`rated`) — an einer bewerteten Aufgabe lehnte der Server ihn ab.
 */
export function completeTaskRequest(
  taskId: string,
  options: { effortOverride?: number; completionNote?: string; standardPoints?: number },
  rated: boolean,
): CompleteTaskRequest {
  const { effortOverride, completionNote, standardPoints } = options
  const payload: CompleteTaskRequest = { taskId }

  if (effortOverride !== undefined) payload.effortOverride = effortOverride
  if (completionNote?.trim()) payload.completionNote = completionNote
  if (rated) payload.standardPoints = standardPoints

  return payload
}
