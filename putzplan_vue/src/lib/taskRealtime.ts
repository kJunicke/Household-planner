/**
 * Was ein Realtime-Ereignis an `tasks` bzw. `task_completions` an den Listen des
 * `taskStore` ändert. Die Funktionen hier entscheiden nur; ausgeführt wird im Store
 * (`applyListOp`), dort steht auch alles mit Nebenwirkung (Projekt-Summen, Logs).
 */
import type { Task, TaskCompletion, EnrichedCompletion } from '@/types/Task'
import type { ChangeDuringLoad } from './rowMerge'
import { isOptimistic } from './completionHistory'

/**
 * Eine Änderung an einer Liste. `push` und `replace` ändern die Liste an Ort und
 * Stelle, `remove` ersetzt sie durch eine gefilterte — genau so, wie der Store es
 * vor dem Herauslösen tat.
 */
export type ListOp<T> =
  | { kind: 'none' }
  | { kind: 'push'; row: T }
  | { kind: 'replace'; index: number; row: T }
  | { kind: 'remove'; id: string }

/** Führt `op` an `list.value` aus; `keyOf` ist der Schlüssel für `remove`. */
export function applyListOp<T>(
  list: { value: T[] },
  op: ListOp<T>,
  keyOf: (row: T) => string,
): void {
  switch (op.kind) {
    case 'push':
      list.value.push(op.row)
      break
    case 'replace':
      list.value[op.index] = op.row
      break
    case 'remove':
      list.value = list.value.filter((row) => keyOf(row) !== op.id)
      break
  }
}

/** Ein Realtime-Ereignis an `tasks`, so weit es hier gelesen wird. */
export interface TaskRealtimeEvent {
  eventType: string
  new: Task
  old: Pick<Task, 'task_id'>
}

/**
 * Was ein Ereignis an `tasks` bewirkt: die Änderung der Liste und die Notiz für
 * einen gerade laufenden Ladevorgang (→ `mergeLoadedRows`; `null` = nichts zu
 * merken). `isInFlight`: eine eigene Mutation dieser Zeile ist unterwegs.
 */
export function taskEventOutcome(
  tasks: readonly Task[],
  event: TaskRealtimeEvent,
  isInFlight: (taskId: string) => boolean,
): { note: { id: string; change: ChangeDuringLoad<Task> } | null; op: ListOp<Task> } {
  // INSERT - Neuer Task wurde erstellt
  if (event.eventType === 'INSERT') {
    const newTask = event.new
    // Quick-Aufgaben kommen gleich gelöscht an; ohne diese Prüfung
    // stünden sie als „Erledigt"-Zettel auf der Wand.
    if (newTask.deleted_at) {
      return { note: { id: newTask.task_id, change: { kind: 'remove' } }, op: { kind: 'none' } }
    }
    const note = { id: newTask.task_id, change: { kind: 'upsert' as const, row: newTask } }
    // Nur hinzufügen wenn nicht schon vorhanden (Race Condition vermeiden)
    if (tasks.find((t) => t.task_id === newTask.task_id)) return { note, op: { kind: 'none' } }
    return { note, op: { kind: 'push', row: newTask } }
  }

  // UPDATE - Task wurde geändert
  if (event.eventType === 'UPDATE') {
    const updatedTask = event.new
    // Löschen ist ein UPDATE auf `deleted_at`. Vor dem Echo-Schutz:
    // eine gelöschte Zeile darf auch eine laufende Mutation nicht
    // auf der Wand halten.
    if (updatedTask.deleted_at) {
      return {
        note: { id: updatedTask.task_id, change: { kind: 'remove' } },
        op: { kind: 'remove', id: updatedTask.task_id },
      }
    }
    // Echo-Schutz: eine Zeile, deren eigene Mutation gerade
    // unterwegs ist, wird nicht überschrieben — sonst springt
    // der optimistische Zustand kurz zurück.
    if (isInFlight(updatedTask.task_id)) return { note: null, op: { kind: 'none' } }
    const note = { id: updatedTask.task_id, change: { kind: 'upsert' as const, row: updatedTask } }
    const index = tasks.findIndex((t) => t.task_id === updatedTask.task_id)
    if (index !== -1) return { note, op: { kind: 'replace', index, row: updatedTask } }
    // Eine wiederhergestellte Aufgabe (`deleted_at` geleert) kommt als
    // UPDATE einer Zeile, die hier fehlt.
    return { note, op: { kind: 'push', row: updatedTask } }
  }

  // DELETE - Task wurde gelöscht
  if (event.eventType === 'DELETE') {
    const deletedId = event.old.task_id
    return {
      note: { id: deletedId, change: { kind: 'remove' } },
      op: { kind: 'remove', id: deletedId },
    }
  }

  return { note: null, op: { kind: 'none' } }
}

/**
 * Was ein Realtime-INSERT an `task_completions` an der Liste ändert. Das
 * Nachziehen der Projekt-Summen gehört nicht hierher: es läuft im Store vorher,
 * bei jedem Ereignis.
 */
export function completionInsertOp(
  completions: readonly (TaskCompletion | EnrichedCompletion)[],
  newCompletion: TaskCompletion,
): ListOp<TaskCompletion> {
  if (completions.find((c) => c.completion_id === newCompletion.completion_id))
    return { kind: 'none' }

  // Echo einer eigenen optimistischen Completion: die Prüfung
  // auf completion_id greift hier nicht (die ID kommt erst vom
  // Server), deshalb über task_id + user_id die optimistische
  // Zeile ERSETZEN statt zu duplizieren.
  const optimisticIndex = completions.findIndex(
    (c) =>
      isOptimistic(c) && c.task_id === newCompletion.task_id && c.user_id === newCompletion.user_id,
  )
  if (optimisticIndex !== -1) return { kind: 'replace', index: optimisticIndex, row: newCompletion }

  return { kind: 'push', row: newCompletion }
}
