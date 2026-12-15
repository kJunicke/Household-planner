/**
 * Der Stempel-Automat (→ CONTEXT.md, "Überstempeln"): 0 (kein Nachdruck) → 1 WICHTIG →
 * 2 DRINGEND → 0. Bedient wird er über `taskStore.cycleEmphasisLevel`; hier stehen nur
 * die Regeln, ohne Server.
 */
import type { Task } from '@/types/Task'
import { drawProjectPhraseSlot, projectPhraseSlotOf } from './projectPhrases'

/**
 * Die Task-Felder, die ein **Stempeltipp** anfasst (→ `cycleEmphasisLevel`).
 *
 * Ein eigener Typ neben `RowSnapshot` und **nicht** dieselbe Liste: der Stempel fasst
 * `project_saying_index` an, eine Erledigung nie (Projekte verlieren ihren Nachdruck gar
 * nicht, → CONTEXT.md „Überstempeln"). Stünde die Spalte in `RowSnapshot`, führe sie
 * durch `undoCompletion` mit, das seine Felder einzeln zurückschreibt — und ein
 * Zurückkleben könnte einen Projektspruch überschreiben, der mit dieser Erledigung nichts
 * zu tun hatte.
 *
 * Umgekehrt MUSS der Spruch hier drinstehen: der Tipp, der den Stapel abräumt, ändert
 * **zwei** Werte. Rollte nur die Stufe zurück, stünde nach einem gescheiterten Schreiben
 * der alte Stapel mit dem neuen Spruch da — ein Zustand, den es serverseitig nie gab.
 */
export type StampSnapshot = Pick<Task, 'task_id' | 'emphasis_level' | 'project_saying_index'>

/**
 * Ein Tipp auf den Stempel: dreht `task` an Ort und Stelle eine Stufe weiter und
 * liefert den Schnappschuss davor. `draw` zieht den nächsten Projektspruch
 * (austauschbar für Tests).
 */
export function applyStampTap(
  task: Task,
  draw: (currentSlot: number | null) => number = drawProjectPhraseSlot,
): StampSnapshot {
  // NICHT `snapshotOf`: das ist der Schnappschuss einer ERLEDIGUNG. Der
  // Stempel fasst andere Felder an — siehe `StampSnapshot`.
  const snapshot: StampSnapshot = {
    task_id: task.task_id,
    emphasis_level: task.emphasis_level,
    project_saying_index: task.project_saying_index,
  }

  const next = ((task.emphasis_level + 1) % 3) as 0 | 1 | 2
  task.emphasis_level = next

  // ABRÄUMEN (2 → 0) DREHT DEN PROJEKTSPRUCH WEITER
  // (→ CONTEXT.md, „Projektspruch").
  //
  // Genau dieser eine Übergang, und nur an einem PROJEKT: solange der
  // Stapel wächst (0 → 1 → 2), bleibt der Untergrund liegen — die beiden
  // oberen Lagen legen sich darüber, und ein Grundabdruck, der dabei das
  // Wort wechselte, sähe aus wie ein zweiter, unverstandener Vorgang.
  //
  // Diese beiden Lagen tragen an einem Projekt seit dem 05.09.2026 ZWEI
  // WEITERE PROJEKTSPRÜCHE, nicht WICHTIG und DRINGEND (hier stand bis
  // dahin das Gegenteil). Sie werden nicht gespeichert, sondern aus dem
  // Grundplatz abgeleitet (`projectPhraseStackOf`) — deshalb wechselt der
  // eine Schreibvorgang den GANZEN Stapel auf einmal.
  //
  // Der neue Platz wird GEZOGEN und GESPEICHERT, nicht aus der
  // Aufgaben-Kennung gerechnet: eine Ableitung wäre je Gerät gleich, aber
  // eben auch je Abräumen gleich — der Spruch bliebe für immer derselbe.
  // Deshalb hängt er an einer Spalte und nicht an einer Formel.
  if (next === 0 && task.task_type === 'project') {
    task.project_saying_index = draw(projectPhraseSlotOf(task))
  }

  return snapshot
}

/**
 * Was ein Stempeltipp in die Zeile schreibt, aus dem Stand von `task`.
 *
 * `project_saying_index` steht nur im UPDATE, wenn die Zeile ein Projekt
 * ist. An jeder anderen Aufgabe trägt die Spalte zwar einen gültigen Wert
 * (NOT NULL mit Default), er bedeutet dort aber nichts — ihn bei jedem
 * Stempeltipp mitzuschreiben hieße, eine Spalte anzufassen, die diese
 * Aufgabe gar nicht benutzt.
 */
export function stampPatchOf(
  task: Pick<Task, 'task_type' | 'emphasis_level' | 'project_saying_index'>,
): {
  emphasis_level: 0 | 1 | 2
  project_saying_index?: number
} {
  const patch: { emphasis_level: 0 | 1 | 2; project_saying_index?: number } = {
    emphasis_level: task.emphasis_level,
  }
  if (task.task_type === 'project') {
    patch.project_saying_index = task.project_saying_index
  }
  return patch
}
