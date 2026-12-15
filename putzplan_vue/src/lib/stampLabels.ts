/**
 * Die Worte UM den Stempel eines Zettels (→ `WallNote.vue`, `.due-stamp`):
 * welcher Nachdruck obenauf liegt und was der Tooltip sagt. Die Abdrücke
 * selbst stapelt `stampStackOf`.
 */
import type { Task } from '@/types/Task'

type StampedTask = Pick<Task, 'task_type' | 'emphasis_level'>

/**
 * Der **Nachdruck** — was von Hand auf den Grundabdruck gelegt wurde
 * (→ CONTEXT.md „Überstempeln"); `null` heißt: sauber.
 *
 * Am Projekt gibt es diese Wörter nicht (jede Stufe trägt einen Spruch, die
 * Stufe steht in der Farbe) — dort bewusst `null`, statt ein Wort zu behaupten,
 * das nirgends steht. Gebraucht nur für den Tooltip; was oben liegt, sagt
 * `stampLayers`. Die Modulo-Logik liegt im Store (`cycleEmphasisLevel`).
 */
function emphasisLabel(task: StampedTask): string | null {
  if (task.task_type === 'project') return null
  if (task.emphasis_level === 1) return 'WICHTIG'
  if (task.emphasis_level === 2) return 'DRINGEND'
  return null
}

/**
 * Der Tooltip am Stempel. Am Projekt steht kein Stufenwort da, die Stufe ist
 * eine Farbe — dort wird sie gezählt statt benannt.
 */
export function stampTitle(task: StampedTask, { loose }: { loose?: boolean } = {}): string {
  if (loose) return 'Erledigt — erst anpinnen, dann überstempeln'
  if (task.emphasis_level === 0) return 'Tippen: überstempeln'
  const label = emphasisLabel(task)
  if (label) return `Überstempelt: ${label} — tippen zum Weiterdrehen`
  return `Überstempelt: ${task.emphasis_level}× — tippen zum Weiterdrehen`
}
