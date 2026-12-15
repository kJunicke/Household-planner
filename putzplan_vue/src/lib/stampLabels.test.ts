import { describe, expect, it } from 'vitest'

import type { Task } from '@/types/Task'

import { stampTitle } from './stampLabels'

const task = (task_type: Task['task_type'], emphasis_level: Task['emphasis_level']) => ({
  task_type,
  emphasis_level,
})

describe('stampTitle', () => {
  it('sauber lädt er zum Überstempeln ein', () => {
    expect(stampTitle(task('recurring', 0))).toBe('Tippen: überstempeln')
    expect(stampTitle(task('project', 0))).toBe('Tippen: überstempeln')
  })

  it('nennt den Nachdruck beim Wort', () => {
    expect(stampTitle(task('recurring', 1))).toBe('Überstempelt: WICHTIG — tippen zum Weiterdrehen')
    expect(stampTitle(task('daily', 2))).toBe('Überstempelt: DRINGEND — tippen zum Weiterdrehen')
    expect(stampTitle(task('one-time', 2))).toBe('Überstempelt: DRINGEND — tippen zum Weiterdrehen')
  })

  it('am Projekt wird die Stufe gezählt statt benannt', () => {
    expect(stampTitle(task('project', 1))).toBe('Überstempelt: 1× — tippen zum Weiterdrehen')
    expect(stampTitle(task('project', 2))).toBe('Überstempelt: 2× — tippen zum Weiterdrehen')
  })

  it('am losen Zettel zuerst anpinnen, egal welche Stufe', () => {
    for (const level of [0, 1, 2] as const)
      expect(stampTitle(task('recurring', level), { loose: true })).toBe(
        'Erledigt — erst anpinnen, dann überstempeln',
      )
    expect(stampTitle(task('recurring', 1), { loose: false })).toBe(
      'Überstempelt: WICHTIG — tippen zum Weiterdrehen',
    )
  })
})
