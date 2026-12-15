import { describe, expect, it } from 'vitest'

import {
  compareNewestFirst,
  enrichCompletions,
  isOptimistic,
  optimisticCompletionOf,
  type CompletionHistoryRow,
} from './completionHistory'

const row = (overrides: Partial<CompletionHistoryRow> = {}): CompletionHistoryRow => ({
  completion_id: 'c1',
  completed_at: '2026-12-15T08:00:00Z',
  user_id: 'anna',
  task_id: 't',
  effort_override: 3,
  completion_note: null,
  is_quick: false,
  tasks: { title: 'Bad putzen', household_id: 'h1', deleted_at: null },
  ...overrides,
})

const members = [
  { user_id: 'anna', display_name: 'Anna' },
  { user_id: 'ben', display_name: 'Ben' },
]

describe('optimisticCompletionOf', () => {
  it('builds a completion that carries the client id', () => {
    const c = optimisticCompletionOf({
      clientMutationId: 'm1',
      taskId: 't',
      userId: 'anna',
      now: '2026-12-15T08:00:00Z',
      effort: 4,
      completionNote: '  Fenster auch  ',
    })
    expect(c).toEqual({
      clientMutationId: 'm1',
      completion_id: 'optimistic-m1',
      task_id: 't',
      user_id: 'anna',
      completed_at: '2026-12-15T08:00:00Z',
      effort_override: 4,
      completion_note: 'Fenster auch',
    })
    expect(isOptimistic(c)).toBe(true)
  })

  it('stores a blank or missing note as null', () => {
    const base = { clientMutationId: 'm', taskId: 't', userId: 'u', now: 'n', effort: 1 }
    expect(optimisticCompletionOf({ ...base, completionNote: '   ' }).completion_note).toBeNull()
    expect(optimisticCompletionOf(base).completion_note).toBeNull()
  })
})

describe('isOptimistic', () => {
  it('is false for a server row', () => {
    const { completion_id, task_id, user_id, completed_at, effort_override } = row()
    expect(
      isOptimistic({
        completion_id,
        task_id,
        user_id,
        completed_at,
        effort_override,
        completion_note: null,
      }),
    ).toBe(false)
  })
})

describe('compareNewestFirst', () => {
  it('puts the newest first and breaks ties by the larger id', () => {
    const rows = [
      { completion_id: 'a', completed_at: '2026-12-14T08:00:00Z' },
      { completion_id: 'b', completed_at: '2026-12-15T08:00:00Z' },
      { completion_id: 'c', completed_at: '2026-12-15T08:00:00Z' },
    ]
    expect(rows.sort(compareNewestFirst).map((r) => r.completion_id)).toEqual(['c', 'b', 'a'])
  })
})

describe('enrichCompletions', () => {
  it('adds task title and member name', () => {
    expect(enrichCompletions([row({ completion_note: 'Notiz' })], members, 'h1')).toEqual([
      {
        completion_id: 'c1',
        completed_at: '2026-12-15T08:00:00Z',
        user_id: 'anna',
        task_id: 't',
        effort_override: 3,
        completion_note: 'Notiz',
        isDeleted: false,
        isQuick: false,
        tasks: { title: 'Bad putzen' },
        household_members: { display_name: 'Anna' },
      },
    ])
  })

  it('reads the joined task from an array too', () => {
    const [c] = enrichCompletions(
      [row({ tasks: [{ title: 'Keller', household_id: 'h1', deleted_at: null }] })],
      members,
      'h1',
    )
    expect(c.tasks.title).toBe('Keller')
  })

  it('drops completions of other households and without a task', () => {
    const rows = [
      row({ completion_id: 'x', tasks: { title: 'X', household_id: 'h2', deleted_at: null } }),
      row({ completion_id: 'n', tasks: null }),
      row({ completion_id: 'e', tasks: [] }),
      row({ completion_id: 'k' }),
    ]
    expect(enrichCompletions(rows, members, 'h1').map((c) => c.completion_id)).toEqual(['k'])
  })

  it('flags a deleted task and a quick task', () => {
    const [c] = enrichCompletions(
      [
        row({
          is_quick: true,
          tasks: { title: 'Quick', household_id: 'h1', deleted_at: '2026-12-15T08:00:00Z' },
        }),
      ],
      members,
      'h1',
    )
    expect(c.isDeleted).toBe(true)
    expect(c.isQuick).toBe(true)
  })

  it('falls back for missing title, member, note and quick flag', () => {
    const [c] = enrichCompletions(
      [
        row({
          user_id: 'gone',
          completion_note: undefined,
          is_quick: undefined,
          tasks: { title: '', household_id: 'h1', deleted_at: null },
        }),
      ],
      members,
      'h1',
    )
    expect(c.tasks.title).toBe('Unbekannte Aufgabe')
    expect(c.household_members.display_name).toBe('Unbekannt')
    expect(c.completion_note).toBeNull()
    expect(c.isQuick).toBe(false)
  })

  it('keeps the order of the rows', () => {
    const rows = [row({ completion_id: 'b' }), row({ completion_id: 'a' })]
    expect(enrichCompletions(rows, members, 'h1').map((c) => c.completion_id)).toEqual(['b', 'a'])
  })
})
