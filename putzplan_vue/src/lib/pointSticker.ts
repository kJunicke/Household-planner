/**
 * Form des Punkte-Stickers auf dem Zettel: die Silhouette trägt den Wert, die
 * Zahl bestätigt ihn nur. Seit der offenen Skala (→ ADR-0005, 1 Punkt ≈ 5
 * Minuten) steht eine Form für ein **Band** von Punkten, nicht mehr für genau
 * eine Zahl.
 *
 * Die Bänder beginnen an den Schnelloptionen des Startbestands (1, 2, 3, 5, 8,
 * 12 — `seed_point_benchmarks`), plus ein letztes ab 20 (über anderthalb
 * Stunden). Gesetzt, nicht gemessen.
 *
 * 0 Kreis ohne Wert (alles über `deduct` eingesammelt) · 1 Kreis · 2 Quadrat ·
 * 3 Sechseck · 4 Wappen · 5 Stern · 6 Sonne.
 */
const BAND_STARTS = [1, 3, 5, 8, 12, 20] as const

export type StickerStage = 0 | 1 | 2 | 3 | 4 | 5 | 6

export function stickerStage(points: number): StickerStage {
  let stage = 0
  for (const start of BAND_STARTS) if (points >= start) stage++
  return stage as StickerStage
}
