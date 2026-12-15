/**
 * Prüfung der Wochenziel-Eingabe in der Settings-Sidebar (→ CONTEXT.md
 * „Wochenziel“). Die Grenzen kommen als Parameter, weil sie beim Store liegen
 * (`MIN_WEEKLY_GOAL_POINTS` / `MAX_WEEKLY_GOAL_POINTS`), der sie beim Speichern
 * noch einmal prüft.
 *
 * Gibt den Fehlertext für das Formular zurück, oder `null`, wenn die Zahl
 * gespeichert werden darf.
 */
export const weeklyGoalError = (
  value: number | null | undefined,
  min: number,
  max: number,
): string | null => {
  // `v-model.number` lässt ein leeres Feld als `''` stehen; `Number.isFinite`
  // fängt das samt NaN ab.
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 'Bitte eine Punktzahl eintragen'
  }
  if (!Number.isInteger(value)) return 'Nur ganze Punkte'
  if (value < min || value > max) {
    return `Zwischen ${min} und ${max} Punkten`
  }
  return null
}
