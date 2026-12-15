/**
 * Erledigungen in der Liste `taskStore.completions`: die optimistische Zeile, die
 * eine Erledigung bis zur Serverantwort trägt, und die angereicherte Historie, die
 * `fetchCompletions` lädt.
 */
import type { EnrichedCompletion, TaskCompletion } from '@/types/Task'
import type { HouseholdMember } from '@/types/households'

/**
 * Optimistische Completion: trägt eine Client-Kennung, weil die `completion_id`
 * erst vom Server kommt. Das INSERT-Echo aus Realtime ersetzt den Eintrag
 * darüber, statt ihn zu duplizieren.
 */
export type OptimisticCompletion = TaskCompletion & { clientMutationId: string }

export const isOptimistic = (c: TaskCompletion | EnrichedCompletion): c is OptimisticCompletion =>
  'clientMutationId' in c

/**
 * Die optimistische Completion einer Erledigung — mit Client-Kennung, damit das
 * INSERT-Echo sie ersetzt statt sie zu duplizieren. `effort` ist die Schätzung
 * (→ `estimateCompletionPoints`); eine Notiz aus Leerzeichen ist keine.
 */
export function optimisticCompletionOf(input: {
  clientMutationId: string
  taskId: string
  userId: string
  now: string
  effort: number
  completionNote?: string
}): OptimisticCompletion {
  return {
    clientMutationId: input.clientMutationId,
    completion_id: `optimistic-${input.clientMutationId}`,
    task_id: input.taskId,
    user_id: input.userId,
    completed_at: input.now,
    effort_override: input.effort,
    completion_note: input.completionNote?.trim() || null,
  }
}

/** Die Aufgabe am Inner Join von `fetchCompletions`. */
interface JoinedTask {
  title: string
  household_id: string
  deleted_at: string | null
}

/** Eine Zeile, wie `fetchCompletions` sie aus `task_completions` mit `tasks!inner` holt. */
export interface CompletionHistoryRow {
  completion_id: string
  completed_at: string
  user_id: string
  task_id: string
  effort_override: number
  completion_note?: string | null
  is_quick?: boolean
  tasks: JoinedTask | JoinedTask[] | null
}

/**
 * Neueste zuerst, wie es Historie und Übersicht erwarten. Gleichstand über
 * den PK, damit die Reihenfolge nicht von der Seitengrenze abhängt.
 */
export function compareNewestFirst(
  a: Pick<TaskCompletion, 'completion_id' | 'completed_at'>,
  b: Pick<TaskCompletion, 'completion_id' | 'completed_at'>,
): number {
  const diff = Date.parse(b.completed_at) - Date.parse(a.completed_at)
  if (diff !== 0) return diff
  return a.completion_id < b.completion_id ? 1 : a.completion_id > b.completion_id ? -1 : 0
}

const joinedTaskOf = (row: CompletionHistoryRow): JoinedTask | null | undefined =>
  Array.isArray(row.tasks) ? row.tasks[0] : row.tasks

/**
 * Die Historie aus den geladenen Zeilen: nur Erledigungen an Aufgaben des
 * Haushalts `householdId`, jede mit Aufgabentitel, Lösch- und Quick-Flag und dem
 * Namen des Mitglieds aus `members`. Die Reihenfolge bleibt die von `rows`.
 */
export function enrichCompletions(
  rows: readonly CompletionHistoryRow[],
  members: readonly Pick<HouseholdMember, 'user_id' | 'display_name'>[],
  householdId: string,
): EnrichedCompletion[] {
  // Filtere auf aktuellen Household
  const filteredData = rows.filter(
    (completion) => joinedTaskOf(completion)?.household_id === householdId,
  )

  // Enriche mit display_name via Frontend-Matching
  // user_id → householdMembers (bereits im Store geladen)
  return filteredData.map((completion) => {
    const taskData = joinedTaskOf(completion)

    // Task-Titel: Bei Soft-Deleted Tasks ist deleted_at gesetzt
    const isDeleted = taskData?.deleted_at !== null
    const taskTitle = taskData?.title || 'Unbekannte Aufgabe'

    return {
      completion_id: completion.completion_id,
      completed_at: completion.completed_at,
      user_id: completion.user_id, // WICHTIG: user_id für Stats-Berechnung
      task_id: completion.task_id, // WICHTIG: task_id für Effort-Lookup
      effort_override: completion.effort_override, // UNIFIED: ALWAYS set (Single Source of Truth)
      completion_note: completion.completion_note || null,
      isDeleted, // NEU: Flag für gelöschte Tasks (UI kann Badge anzeigen)
      isQuick: completion.is_quick ?? false, // Quick-Aufgabe (nur Historie)
      tasks: {
        title: taskTitle,
      },
      household_members: {
        display_name:
          members.find((m) => m.user_id === completion.user_id)?.display_name || 'Unbekannt',
      },
    }
  })
}
