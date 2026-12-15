import { describe, expect, it } from 'vitest'

import type { CompletionWithEffort, HouseholdMember } from '@/types/households'
import { DEFAULT_MEMBER_COLOR } from './memberColors'
import { weeklyContributions, weeklyPointsByUser } from './weeklyPoints'

const completion = (
  userId: string,
  effortOverride: number | null,
  taskEffort: number | null | 'no-task',
): CompletionWithEffort => ({
  user_id: userId,
  task_id: 't',
  completed_at: '2026-12-14T10:00:00Z',
  effort_override: effortOverride,
  tasks: taskEffort === 'no-task' ? null : { effort: taskEffort },
})

const member = (userId: string, name: string, color: string): HouseholdMember => ({
  user_id: userId,
  household_id: 'h',
  display_name: name,
  user_color: color,
})

describe('weeklyPointsByUser', () => {
  it('zählt je User die Punkte der Aufgabe zusammen', () => {
    const points = weeklyPointsByUser([completion('a', null, 3), completion('a', null, 5)])
    expect(points.get('a')).toBe(8)
  })

  it('ein Override schlägt die Punkte der Aufgabe, auch ein Override von 0', () => {
    const points = weeklyPointsByUser([completion('a', 7, 3), completion('b', 0, 3)])
    expect(points.get('a')).toBe(7)
    expect(points.get('b')).toBe(0)
  })

  it('ohne Punkte an der Aufgabe oder ohne Aufgabe zählt die Erledigung 1', () => {
    const points = weeklyPointsByUser([
      completion('a', null, null),
      completion('a', null, 'no-task'),
    ])
    expect(points.get('a')).toBe(2)
  })

  it('wer nichts erledigt hat, steht nicht in der Tabelle', () => {
    const points = weeklyPointsByUser([completion('a', null, 2)])
    expect([...points.keys()]).toEqual(['a'])
  })
})

describe('weeklyContributions', () => {
  it('folgt der Mitgliederliste, nie der Punktzahl', () => {
    const members = [member('a', 'Anna', '#111'), member('b', 'Ben', '#222')]
    const result = weeklyContributions(
      members,
      new Map([
        ['a', 1],
        ['b', 9],
      ]),
    )
    expect(result.map((c) => c.userId)).toEqual(['a', 'b'])
    expect(result).toEqual([
      { userId: 'a', name: 'Anna', color: '#111', points: 1 },
      { userId: 'b', name: 'Ben', color: '#222', points: 9 },
    ])
  })

  it('ein Mitglied ohne Erledigung erscheint mit 0', () => {
    expect(weeklyContributions([member('a', 'Anna', '#111')], new Map())[0]?.points).toBe(0)
  })

  it('ohne Namen „Unbekannt“, ohne Farbe die Standardfarbe', () => {
    expect(weeklyContributions([member('a', '', '')], new Map())[0]).toEqual({
      userId: 'a',
      name: 'Unbekannt',
      color: DEFAULT_MEMBER_COLOR,
      points: 0,
    })
  })
})
