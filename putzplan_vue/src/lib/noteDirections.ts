/**
 * Was eine Richtung des Kranzes an einem Zettel auslöst (→ `useDirectionPress`,
 * Beschriftung in `WallDirectionMenu`). Reine Zuordnung; ausgeführt wird in
 * `WallNote.vue`, das auf das Ergebnis schaltet.
 *
 * Die Belegung ist in `WallDirectionMenu` beschriftet und in `WallNote.vue`
 * ausgeführt — beide Listen müssen dieselbe Aussage machen. Drei Richtungen
 * öffnen die Dialoge vom Bearbeiten-Knopf; nur „unten" handelt sofort, weil es
 * der Schnellweg ist, den die Beschriftung lehren soll.
 *
 * **Projekte** haben keinen Kranz, also auch keine Beschriftung: „unten" öffnet
 * das Arbeitsfenster, die anderen drei tun **nichts** — eine Aktion ohne
 * Beschriftung wäre eine unsichtbare.
 */
import type { PressDirection } from '@/composables/useDirectionPress'
import type { Task } from '@/types/Task'
import { isUnrated } from './taskPoints'

/** `tear` heißt: der Weg des Abreißens, mit Punktwahl davor, wenn unbewertet. */
type NoteAction = 'none' | 'project-work' | 'tear' | 'postpone' | 'assign' | 'complete'

/**
 * Was am losen Zettel nichts tut: „verschieben" — eine erledigte Aufgabe wird
 * nicht verschoben (→ `noteDirectionAction`). Der Kranz lässt die Richtung
 * unbeschriftet, statt einen toten Eintrag anzubieten.
 */
export const LOOSE_DEAD_DIRECTIONS: readonly PressDirection[] = ['up']

export function noteDirectionAction(
  direction: PressDirection,
  note: { isProject: boolean; loose?: boolean; unrated: boolean },
): NoteAction {
  if (note.isProject) return direction === 'down' ? 'project-work' : 'none'
  if (direction === 'down') return 'tear'
  // Ein loser Zettel ist erledigt, und „erledigt UND verschoben" darf nicht
  // entstehen (→ `showPostpone` in `TaskEditModal.vue`). Erst anpinnen.
  if (direction === 'up') return note.loose ? 'none' : 'postpone'
  if (direction === 'left') return 'assign'
  // Unbewertet gibt es keine Standardpunkte, von denen man abwiche: auch
  // „rechts“ ist dann das erste Bewerten (→ `tearNote`).
  return note.unrated ? 'tear' : 'complete'
}

// --- Kranz an einem Zettelchen -----------------------------------------------

type SubtaskAction = 'none' | 'edit' | 'tear' | 'assign' | 'complete'

type PressedSubtask = Pick<Task, 'completed' | 'subtask_points_mode' | 'effort'>

/**
 * Was am Zettelchen nichts tut: abgehakt ist es fertig, eine Checkliste hat
 * keine Punkte. `tracksProgress`: der Elternteil ist nicht täglich (an einem
 * täglichen Zettel wird ein Zettelchen nie abgehakt).
 */
export function subtaskDeadDirections(
  subtask: PressedSubtask,
  tracksProgress: boolean,
): PressDirection[] {
  if (tracksProgress && subtask.completed) return ['down', 'right']
  if (subtask.subtask_points_mode === 'checklist') return ['right']
  return []
}

/**
 * Wer lange auf einem **Zettelchen** verweilt, bekommt den Kranz für die
 * Unteraufgabe. Dort ist „oben" **bearbeiten** statt verschieben: verschobene
 * Unteraufgaben weckt der nächtliche Cron nicht (`reset_recurring_tasks`
 * kennt nur Hauptaufgaben), sie blieben für immer abgehakt.
 */
export function subtaskDirectionAction(
  direction: PressDirection,
  subtask: PressedSubtask,
  tracksProgress: boolean,
): SubtaskAction {
  if (subtaskDeadDirections(subtask, tracksProgress).includes(direction)) return 'none'
  if (direction === 'up') return 'edit'
  // Unbewertet gibt es keine Standardpunkte, von denen man abwiche (wie am Zettel).
  if (direction === 'down' || (direction === 'right' && isUnrated(subtask))) return 'tear'
  return direction === 'left' ? 'assign' : 'complete'
}
