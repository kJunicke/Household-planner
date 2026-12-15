/**
 * Die Keyframes der FLIP-Flugbahn eines Zettels beim Neupacken (→ `animateMoves`
 * in `WallView.vue`, das sie per Web Animations API abspielt): abnehmen
 * (Schatten wächst, Neigung richtet sich auf) → fliegen → kleiner Überschwinger
 * → andocken.
 *
 * `dx`/`dy`: Abstand vom alten zum neuen Platz (alt − neu), denn der Flug
 * beginnt dort, wo der Zettel vorher hing, und endet ohne Versatz. `rot`: die
 * Neigung des Zettels (`rotationOf`), in der er am Ende wieder hängt.
 */
// Ein `type`, kein `interface`: nur so passt es auf die Indexsignatur von `Keyframe`.
type FlipKeyframe = {
  transform: string
  boxShadow: string
  offset: number
}

export function flipKeyframes(dx: number, dy: number, rot: number): FlipKeyframe[] {
  const lift = `translate(${dx * 0.6}px, ${dy * 0.6 - 8}px) rotate(${rot * 0.25}deg) scale(1.07)`
  return [
    {
      transform: `translate(${dx}px, ${dy}px) rotate(${rot}deg) scale(1)`,
      boxShadow: 'var(--pw-shadow)',
      offset: 0,
    },
    { transform: lift, boxShadow: 'var(--pw-shadow-lift)', offset: 0.3 },
    {
      transform: `translate(0, 0) rotate(${rot * 0.6}deg) scale(1.035)`,
      boxShadow: 'var(--pw-shadow-lift)',
      offset: 0.74,
    },
    {
      transform: `translate(0, 0) rotate(${rot + 1.4}deg) scale(.985)`,
      boxShadow: 'var(--pw-shadow)',
      offset: 0.88,
    },
    {
      transform: `translate(0, 0) rotate(${rot}deg) scale(1)`,
      boxShadow: 'var(--pw-shadow)',
      offset: 1,
    },
  ]
}
