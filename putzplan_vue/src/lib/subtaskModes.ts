/**
 * Punktmodi der Unteraufgaben: welche unter einer Hauptaufgabe erlaubt sind und
 * wie viel Budget die abziehenden (`deduct`) noch haben. Rein, ohne Store —
 * das Unteraufgaben-Fenster (`SubtaskManagementModal`) rechnet damit.
 */
import type { Task } from '@/types/Task'

/**
 * Wie eine Unteraufgabe bei ihrer Erledigung zählt (→ `Task.subtask_points_mode`):
 * `checklist` 0 Punkte, `deduct` wird von der Hauptaufgabe abgezogen, `bonus`
 * kommt dazu.
 */
export type SubtaskPointsMode = 'checklist' | 'deduct' | 'bonus'

/** Die erlaubten Modi, abhängig vom Typ der Hauptaufgabe. */
export function availableSubtaskModes(parentType: Task['task_type']) {
  if (parentType === 'project') {
    // Projects: only checklist and bonus allowed
    return ['checklist', 'bonus'] as const
  }
  if (parentType === 'daily') {
    // Daily tasks: only bonus allowed (subtasks are always extra rewards)
    return ['bonus'] as const
  }
  // Regular tasks: all modes allowed
  return ['checklist', 'deduct', 'bonus'] as const
}

type DeductRow = Pick<Task, 'subtask_points_mode' | 'effort'>

/**
 * Summe der Standardpunkte aller `deduct`-Unteraufgaben
 * (unbewertete zählen 0, wie in `estimateParentPoints`).
 */
export function deductSum(subtasks: readonly DeductRow[]): number {
  return subtasks
    .filter((s) => s.subtask_points_mode === 'deduct')
    .reduce((sum, s) => sum + (s.effort ?? 0), 0)
}

/**
 * Was vom Budget der Hauptaufgabe noch abgezogen werden kann. Eine unbewertete
 * Hauptaufgabe (`null`) rechnet hier mit 0 — eine Warnung gibt es für sie nicht
 * (→ `deductOverflows`, `deductWouldOverflow`).
 */
export function deductBudgetLeft(parentEffort: number | null, sum: number): number {
  return (parentEffort ?? 0) - sum
}

/**
 * Ziehen die bestehenden Unteraufgaben schon mehr ab, als die Hauptaufgabe
 * hat (Konfigurationsfehler)? Ist die Hauptaufgabe unbewertet, gibt es noch
 * kein Budget — und keine Warnung.
 */
export function deductOverflows(parentEffort: number | null, sum: number): boolean {
  return parentEffort !== null && sum > parentEffort
}

/** Würde die neue Unteraufgabe als `deduct` das Budget überziehen? */
export function deductWouldOverflow(
  mode: SubtaskPointsMode,
  newEffort: number | null,
  parentEffort: number | null,
  sum: number,
): boolean {
  if (mode !== 'deduct' || parentEffort === null) return false
  return sum + (newEffort ?? 0) > parentEffort
}
