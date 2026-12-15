import { describe, expect, it } from 'vitest'

import { flipKeyframes } from './flipKeyframes'

// Die Keyframes, wie sie vor dem Herausziehen inline in `animateMoves`
// (`WallView.vue`) standen.
const inline = (dx: number, dy: number, rot: number) => {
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

describe('flipKeyframes', () => {
  it('fliegt vom alten Platz über das Abheben zum Andocken in der eigenen Neigung', () => {
    expect(flipKeyframes(100, -50, 2)).toEqual([
      {
        transform: 'translate(100px, -50px) rotate(2deg) scale(1)',
        boxShadow: 'var(--pw-shadow)',
        offset: 0,
      },
      {
        transform: 'translate(60px, -38px) rotate(0.5deg) scale(1.07)',
        boxShadow: 'var(--pw-shadow-lift)',
        offset: 0.3,
      },
      {
        transform: 'translate(0, 0) rotate(1.2deg) scale(1.035)',
        boxShadow: 'var(--pw-shadow-lift)',
        offset: 0.74,
      },
      {
        transform: 'translate(0, 0) rotate(3.4deg) scale(.985)',
        boxShadow: 'var(--pw-shadow)',
        offset: 0.88,
      },
      {
        transform: 'translate(0, 0) rotate(2deg) scale(1)',
        boxShadow: 'var(--pw-shadow)',
        offset: 1,
      },
    ])
  })

  it('rundet nichts — Zeichen für Zeichen, was inline stand', () => {
    for (const dx of [0, 0.7, -13.3, 241.25, -0.61])
      for (const dy of [0, 1, -416, 77.77])
        for (const rot of [-3, -1.234, 0, 0.1, 2.9])
          expect(flipKeyframes(dx, dy, rot)).toEqual(inline(dx, dy, rot))
  })
})
