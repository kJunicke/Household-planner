export interface Task {
  task_id: string
  household_id: string
  title: string
  // Standardpunkte (→ CONTEXT.md): ganze Zahl 1–999, gilt bei jeder Erledigung.
  // NULL = unbewertet (→ `isUnrated`): wird beim ersten Erledigen bewertet.
  effort: number | null

  // Task Type - categorizes task behavior
  // 'recurring': Traditional time-based tasks (recurrence_days > 0)
  // 'daily': General daily tasks without recurrence logic (always visible)
  // 'one-time': One-time tasks (recurrence_days = 0)
  // 'project': Long-term projects with continuous work tracking (no recurrence)
  task_type: 'recurring' | 'daily' | 'one-time' | 'project'

  // Entweder nicht wiederholend ODER wiederholend mit Tagen
  // Task wiederholt sich nicht wenn recurrence_days = 0
  recurrence_days: number
  completed: boolean
  last_completed_at: string | null // ISO timestamp, auto-updated via DB trigger from task_completions
  // For projects: Timestamp when project was marked as completed

  // Verschieben: Datum (YYYY-MM-DD), an dem die Aufgabe wieder dran sein soll.
  // NULL = nicht verschoben. KEINE zweite Quelle für "dran" — das bleibt allein
  // `completed`. Diese Spalte ist nur der Weckruf für den nächtlichen Cron,
  // siehe docs/adr/0001-completed-ist-zustand-keine-ableitung.md.
  postponed_until: string | null

  // Task Assignment
  assigned_to: string | null // user_id of assigned household member (optional)
  assignment_permanent: boolean // Whether assignment persists after completion

  // Subtasks - Self-Referencing FK
  parent_task_id: string | null // NULL = parent task, UUID = subtask
  order_index: number // Sorting order for subtasks within parent

  // Subtask Points Mode - Only relevant for SUBTASKS (parent_task_id IS NOT NULL)
  // Determines how THIS INDIVIDUAL subtask effort affects points calculation when completed
  subtask_points_mode: 'checklist' | 'deduct' | 'bonus'
  // 'checklist': This subtask counts 0 points (only for tracking completion)
  // 'deduct': This subtask effort is deducted from parent effort when completed
  // 'bonus': This subtask gives full effort points in addition to parent

  // Überstempeln (→ CONTEXT.md, "Überstempeln"): von Hand gesetzte Aussage "diesmal ist
  // es wichtig", NICHT die berechnete Dringlichkeit. Automat 0 → 1 WICHTIG →
  // 2 DRINGEND → 0, siehe taskStore.cycleEmphasisLevel. Rein optisch — ändert
  // weder Gruppe noch Reihenfolge auf der Pinnwand.
  emphasis_level: 0 | 1 | 2

  // Projektspruch (→ CONTEXT.md, "Projektspruch"): der Listenplatz des Grundabdrucks
  // eines PROJEKTS in `PROJECT_PHRASES` (src/lib/projectPhrases.ts), 0–99. Gespeichert
  // und nicht gerechnet — der Spruch gehört dem Haushalt, alle Geräte sehen dasselbe
  // Wort und ein Neuladen überlebt es. Gezogen wird er bei der Anlage (DB-Default
  // `floor(random() * 100)`) und danach jedes Mal neu, wenn der Abdruckstapel
  // abgeräumt wird (2 → 0, siehe taskStore.cycleEmphasisLevel).
  //
  // Steht auf JEDER Zeile, nicht nur auf Projekten: die Spalte ist `NOT NULL` mit
  // Default (Migration 20260901160000). Gelesen wird sie ausschließlich für
  // `task_type === 'project'`; an allen anderen Zeilen trägt sie einen gültigen, aber
  // bedeutungslosen Wert. Deshalb steht sie hier ohne `| null` — wer sie an einer
  // Nicht-Projekt-Zeile liest, hat kein fehlendes Feld, sondern die falsche Frage.
  project_saying_index: number

  // Soft-Delete: gesetzt = gelöscht. Löschen ist ein UPDATE, Quick-Aufgaben werden
  // gleich gelöscht angelegt — eine Zeile mit gesetztem Wert gehört nie auf die Wand.
  deleted_at: string | null
}

export interface TaskCompletion {
  completion_id: string
  task_id: string // Referenz zur Task (Soft Delete: Task bleibt immer erhalten)
  user_id: string
  completed_at: string // ISO timestamp from Supabase
  effort_override: number // ALWAYS set: Final effort value at completion (0-5) - Single Source of Truth for historical points
  completion_note: string | null // Optional user note (can explain effort adjustment or just document extra work)
}

// Extended type for completions with JOINed data (used in HistoryView)
// fetchCompletions() enriches TaskCompletion with task and member info
export interface EnrichedCompletion extends TaskCompletion {
  isDeleted: boolean // Soft Delete: Task wurde gelöscht aber Daten bleiben erhalten
  isQuick: boolean // Quick-Aufgabe: einmalig erstellt + sofort abgeschlossen, nur in Historie
  tasks: {
    title: string
  }
  household_members: {
    display_name: string
  }
}

/**
 * Bearbeiten einer Unteraufgabe im Unteraufgaben-Fenster. Ohne `effort` bleibt
 * eine unbewertete Unteraufgabe unbewertet (nur umbenannt).
 */
export interface SubtaskEdit {
  title: string
  effort?: number
}
