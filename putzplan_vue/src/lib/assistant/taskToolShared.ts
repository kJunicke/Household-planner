/**
 * Was die Aufgaben-Werkzeuge (`taskTools.ts`, `taskCompleteTools.ts`) gemeinsam
 * haben: Aufgaben laden, die Titelprüfung und die Bausteine der Eingabeschemata.
 */
import type { useTaskStore } from '@/stores/taskStore'
import type { Task } from '@/types/Task'
import { TASK_TITLE_MAX_LENGTH } from '@/lib/limits'
import { error } from './toolKit'
import type { ToolOutcome } from './tools'

export const WALL = { area: 'wall' } as const

export const TASK_ID = { type: 'string', description: 'ID der Aufgabe aus read_tasks' }

/** Die Pinnwand lädt die Aufgaben; ist der Chat woanders geöffnet, fehlen sie noch. */
export async function loadedTasks(
  store: Pick<ReturnType<typeof useTaskStore>, 'tasks' | 'loadTasks'>,
): Promise<Task[]> {
  if (store.tasks.length === 0) await store.loadTasks()
  return store.tasks
}

/** Ein Tag für Claude, z. B. „Sonntag, 22. November“; die Übersicht nennt das heutige Datum. */
export const dateOf = (iso: string) =>
  new Date(iso).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

/** Das Fehlerergebnis für Claude, wenn der Titel leer oder zu lang ist; sonst `null`. */
export function invalidTitle(title: string, empty: string): ToolOutcome | null {
  if (!title) return error(empty)
  if (title.length > TASK_TITLE_MAX_LENGTH) {
    return error(`Titel zu lang: höchstens ${TASK_TITLE_MAX_LENGTH} Zeichen`)
  }
  return null
}
