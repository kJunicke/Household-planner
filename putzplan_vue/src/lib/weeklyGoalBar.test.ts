import { describe, expect, it } from 'vitest'

import {
  burstJets,
  goalBurstStyle,
  goalFillPercent,
  goalOverflowPoints,
  goalPressure,
  goalSegments,
  isGoalOverflowing,
  type WeeklyContribution,
} from './weeklyGoalBar'

const anna: WeeklyContribution = { userId: 'a', name: 'Anna', color: '#4A90E2', points: 20 }
const ben: WeeklyContribution = { userId: 'b', name: 'Ben', color: '#E74C3C', points: 10 }

describe('isGoalOverflowing / goalOverflowPoints', () => {
  it('erst echter Überschuss zählt, punktgenau ist nicht drüber', () => {
    expect(isGoalOverflowing(30, 30)).toBe(false)
    expect(isGoalOverflowing(30, 31)).toBe(true)
    expect(goalOverflowPoints(30, 31)).toBe(1)
  })

  it('ohne Ziel gibt es keinen Überlauf, die +N-Zahl wird nie negativ', () => {
    expect(isGoalOverflowing(0, 12)).toBe(false)
    expect(goalOverflowPoints(30, 12)).toBe(0)
  })
})

describe('goalFillPercent', () => {
  it('rechnet anteilig gegen das Ziel und deckelt bei 100 %', () => {
    expect(goalFillPercent(30, 15)).toBe(50)
    expect(goalFillPercent(30, 90)).toBe(100)
  })

  it('ohne Ziel: voll, sobald es Punkte gibt, sonst leer', () => {
    expect(goalFillPercent(0, 0)).toBe(0)
    expect(goalFillPercent(0, 3)).toBe(100)
  })
})

describe('goalSegments', () => {
  it('teilt den gefüllten Teil nach Punkten, in Reihenfolge der Mitglieder', () => {
    const segments = goalSegments([anna, ben], 30)
    expect(segments.map((s) => s.key)).toEqual(['a', 'b'])
    expect(segments[0].offset).toBe(0)
    expect(segments[0].percent).toBeCloseTo(66.667, 3)
    expect(segments[1].offset).toBeCloseTo(66.667, 3)
    expect(segments[1].percent).toBeCloseTo(33.333, 3)
    expect(segments[1]).toMatchObject({ color: '#E74C3C', points: 10, name: 'Ben' })
  })

  it('ein Mitglied ohne Punkte behält sein Segment mit Breite 0', () => {
    const segments = goalSegments([{ ...anna, points: 0 }, ben], 10)
    expect(segments[0]).toMatchObject({ percent: 0, offset: 0 })
    expect(segments[1]).toMatchObject({ percent: 100, offset: 0 })
  })

  it('ohne Punkte sind alle Segmente 0 breit statt NaN', () => {
    const segments = goalSegments([{ ...anna, points: 0 }], 0)
    expect(segments[0].percent).toBe(0)
  })
})

describe('goalPressure', () => {
  it('ist 0 bis zum Ziel und danach log2(Punkte / Ziel)', () => {
    expect(goalPressure(30, 30)).toBe(0)
    expect(goalPressure(30, 60)).toBe(1)
    expect(goalPressure(30, 50)).toBeCloseTo(0.737, 3)
    expect(goalPressure(30, 102)).toBeCloseTo(1.766, 3)
  })
})

describe('goalBurstStyle', () => {
  it('ohne Druck: exakt die Ruhewerte als CSS-Strings', () => {
    expect(goalBurstStyle(0)).toEqual({
      '--pw-travel': '6.00px',
      '--pw-jet-len': '3.00px',
      '--pw-burst-dur': '1.450s',
      '--pw-burst-strength': '0.350',
      '--pw-jet-h': '1.50px',
      '--pw-glow-peak': '0.080',
      '--pw-glow-half': '2.600s',
    })
  })

  it('bei doppeltem Ziel (P = 1)', () => {
    expect(goalBurstStyle(goalPressure(30, 60))).toEqual({
      '--pw-travel': '10.00px',
      '--pw-jet-len': '5.00px',
      '--pw-burst-dur': '0.967s',
      '--pw-burst-strength': '0.650',
      '--pw-jet-h': '2.10px',
      '--pw-glow-peak': '0.155',
      '--pw-glow-half': '2.300s',
    })
  })

  it('bei Ziel 30 und 50 Punkten', () => {
    expect(goalBurstStyle(goalPressure(30, 50))).toEqual({
      '--pw-travel': '8.95px',
      '--pw-jet-len': '4.47px',
      '--pw-burst-dur': '1.060s',
      '--pw-burst-strength': '0.571',
      '--pw-jet-h': '1.94px',
      '--pw-glow-peak': '0.135',
      '--pw-glow-half': '2.379s',
    })
  })

  it('absurder Überschuss: alles gedeckelt bis auf die Taktrate', () => {
    expect(goalBurstStyle(goalPressure(1, 1000))).toEqual({
      '--pw-travel': '15.00px',
      '--pw-jet-len': '13.00px',
      '--pw-burst-dur': '0.242s',
      '--pw-burst-strength': '1.000',
      '--pw-jet-h': '4.00px',
      '--pw-glow-peak': '0.300',
      '--pw-glow-half': '1.500s',
    })
  })
})

describe('burstJets', () => {
  it('keine Spritzer ohne echten Überschuss', () => {
    expect(burstJets(30, 30, [anna, ben])).toEqual([])
    expect(burstJets(0, 30, [anna, ben])).toEqual([])
  })

  it('knapp drüber: drei Spritzer, Farben reihum, Lage und Phase aus dem Index', () => {
    expect(burstJets(30, 31, [anna, ben])).toEqual([
      { key: 'jet-0', color: '#4A90E2', top: 12, phase: -0 },
      { key: 'jet-1', color: '#E74C3C', top: 49, phase: -0.37 },
      { key: 'jet-2', color: '#4A90E2', top: 86, phase: -0.74 },
    ])
  })

  it('mehr Druck, mehr Spritzer, gedeckelt bei neun', () => {
    expect(burstJets(30, 60, [anna])).toHaveLength(4)
    expect(burstJets(1, 1000, [anna])).toHaveLength(9)
  })

  it('ohne Mitglieder fällt die Farbe auf den Akzent zurück', () => {
    expect(burstJets(30, 31, []).map((jet) => jet.color)).toEqual([
      'var(--pw-accent)',
      'var(--pw-accent)',
      'var(--pw-accent)',
    ])
  })
})
