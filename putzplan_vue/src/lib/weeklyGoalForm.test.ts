import { describe, expect, it } from 'vitest'

import { weeklyGoalError } from './weeklyGoalForm'

describe('weeklyGoalError', () => {
  it('leeres Feld oder keine Zahl verlangt eine Eingabe', () => {
    expect(weeklyGoalError(null, 1, 1000)).toBe('Bitte eine Punktzahl eintragen')
    expect(weeklyGoalError(undefined, 1, 1000)).toBe('Bitte eine Punktzahl eintragen')
    expect(weeklyGoalError(Number.NaN, 1, 1000)).toBe('Bitte eine Punktzahl eintragen')
    expect(weeklyGoalError(Number.POSITIVE_INFINITY, 1, 1000)).toBe(
      'Bitte eine Punktzahl eintragen',
    )
    // `v-model.number` lässt ein leeres Feld als '' stehen.
    expect(weeklyGoalError('' as unknown as number, 1, 1000)).toBe('Bitte eine Punktzahl eintragen')
  })

  it('nur ganze Punkte', () => {
    expect(weeklyGoalError(2.5, 1, 1000)).toBe('Nur ganze Punkte')
  })

  it('außerhalb der Grenzen nennt beide Grenzen', () => {
    expect(weeklyGoalError(0, 1, 1000)).toBe('Zwischen 1 und 1000 Punkten')
    expect(weeklyGoalError(1001, 1, 1000)).toBe('Zwischen 1 und 1000 Punkten')
  })

  it('die Grenzen selbst sind erlaubt', () => {
    expect(weeklyGoalError(1, 1, 1000)).toBeNull()
    expect(weeklyGoalError(1000, 1, 1000)).toBeNull()
    expect(weeklyGoalError(30, 1, 1000)).toBeNull()
  })
})
