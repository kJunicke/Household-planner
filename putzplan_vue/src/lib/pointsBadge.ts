/**
 * Was der Punkte-Sticker oben rechts am Zettel zeigt (→ `WallNote.vue`, `.points`):
 * Text, Form-Klassen und Tooltip. Reine Rechnung; die Zahl selbst
 * (`displayPoints`) und ob die Aufgabe unbewertet ist, bestimmt der Zettel.
 */
import { stickerStage } from './pointSticker'

interface PointsBadgeInput {
  /** **unbewertet** (CONTEXT.md § unbewertet): keine Standardpunkte, nie an einem Projekt. */
  unrated: boolean
  isProject: boolean
  /** Am Projekt die verschlungenen Punkte, sonst was beim Abreißen fliegt. */
  displayPoints: number
}

/**
 * Was im Sticker STEHT. **Nur das Projekt-Abzeichen klemmt bei `999+`:** vier
 * Stellen sprengen die 34 px. Die Klemme gilt nur der ANZEIGE — die Stufe rechnet
 * mit `displayPoints` (siehe `badgeStage`), sonst fiele 1500 auf die Stufe von 999.
 */
export function pointsLabel({ unrated, isProject, displayPoints }: PointsBadgeInput): string {
  // Das Wort, nicht „?“ mit Tooltip: am Telefon gibt es kein Hover. Das weiche
  // Trennzeichen bricht es in den 34 px zu „unbe-“ / „wertet“ (→ `.points--unrated`).
  if (unrated) return 'unbe­wertet'
  return isProject && displayPoints > 999 ? '999+' : String(displayPoints)
}

/**
 * Stufe des Projekt-Abzeichens: 1–5 über den Bändern 0–9, 10–24, 25–49,
 * 50–99, ab 100 (gesetzt, nicht gemessen).
 *
 * **Bewusst eigene Klassen (`points--b1…b5`) statt `points--s0…s6`:** die
 * Sticker-Stufen sind die PUNKTZAHL einer Aufgabe (→ `stickerStage`); ein
 * Projekt mit 21 Punkten bekäme die Sonne und läse sich wie eine Aufgabe, die
 * einmal 21 Punkte bringt, statt „Stufe 2".
 */
export function badgeStage(points: number): 1 | 2 | 3 | 4 | 5 {
  if (points >= 100) return 5
  if (points >= 50) return 4
  if (points >= 25) return 3
  if (points >= 10) return 2
  return 1
}

/**
 * Projekte bekommen das Abzeichen (Grundform, Stufe, Passung), alle anderen den
 * Punkte-Sticker. `points--fitN` setzt die Schriftgröße nach der Stellenzahl,
 * sonst liefe dreistellig über die Innenfläche. Die Fläche bleibt bei allen
 * Stufen 34 × 34 px — anders als der Sticker, der bei `points--s5` wächst.
 */
export function pointsShapeClass(input: PointsBadgeInput): string | string[] {
  const { unrated, isProject, displayPoints } = input
  if (unrated) return 'points--unrated'
  const label = pointsLabel(input)
  if (!isProject) {
    const sticker = `points--s${stickerStage(Math.max(0, displayPoints))}`
    // Dreistellig liefe über die Innenfläche; ein- und zweistellig trägt die Stufe die Größe.
    return label.length >= 3 ? [sticker, 'points--fit3'] : sticker
  }
  return [
    'points--badge',
    `points--b${badgeStage(displayPoints)}`,
    `points--fit${Math.min(4, label.length)}`,
  ]
}

/**
 * Nur dort gesetzt, wo die Klemme etwas verschweigt — sonst wiederholte der
 * Titel nur die sichtbare Zahl.
 */
export function pointsTitle({
  unrated,
  isProject,
  displayPoints,
}: PointsBadgeInput): string | undefined {
  if (unrated) return 'unbewertet — beim Erledigen bewerten'
  return isProject && displayPoints > 999
    ? `Bisher verschlungene Punkte: ${displayPoints}`
    : undefined
}
