/**
 * Das Mitziehen beim Abreißen (`useTearGesture`) als `transform`-Zeichenkette:
 * was am Griff gezogen wird — Zettel, Zettelchen, Aushang einer Daily Quest —,
 * folgt dem Finger nach unten, wandert ein Zehntel davon zur Seite und kippt.
 *
 * Verschiebung und Neigung stehen in **einer** Zeichenkette: ein zweites
 * Inline-`transform` überschriebe die Ruheneigung.
 */
interface TearTilt {
  /** Neigung in Ruhe, in Grad (der Zettel hängt schief, das Zettelchen gerade). */
  rest: number
  /** Zusätzliche Neigung je Pixel Zug. */
  perPx: number
  /** Obergrenze der zusätzlichen Neigung, in Grad. */
  max: number
}

export function tearTransform(pull: number, { rest, perPx, max }: TearTilt): string {
  return `translate(${(pull * 0.1).toFixed(1)}px, ${pull.toFixed(1)}px) rotate(${(rest + Math.min(max, pull * perPx)).toFixed(2)}deg)`
}

/**
 * Der ganze Zettel: in Ruhe nur seine Neigung, erst ab dem ersten Pixel Zug die
 * Verschiebung (→ `noteStyle` in `WallNote.vue`).
 */
export function noteTearTransform(rotation: number, pull: number): string {
  return pull > 0
    ? tearTransform(pull, { rest: rotation, perPx: 0.09, max: 9 })
    : `rotate(${rotation.toFixed(2)}deg)`
}

/** Ein Zettelchen hängt gerade und kippt etwas stärker als der Zettel (→ `miniStyle`). */
export const MINI_TEAR_TILT: TearTilt = { rest: 0, perPx: 0.11, max: 9 }
