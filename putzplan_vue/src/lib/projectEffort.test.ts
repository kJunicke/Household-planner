import { describe, expect, it } from 'vitest'

import { addProjectEffort, parentMapOf } from './projectEffort'

describe('parentMapOf', () => {
  it('maps each subtask to its parent and skips rows without one', () => {
    const map = parentMapOf([
      { task_id: 's1', parent_task_id: 'p1' },
      { task_id: 's2', parent_task_id: 'p2' },
      { task_id: 'x', parent_task_id: null },
    ])
    expect([...map]).toEqual([
      ['s1', 'p1'],
      ['s2', 'p2'],
    ])
  })
})

describe('addProjectEffort', () => {
  const parentOf = new Map([
    ['s1', 'p1'],
    ['s2', 'p1'],
    ['s3', 'p2'],
  ])

  it('sums the completions of every subtask into its project', () => {
    const totals: Record<string, number> = {}
    addProjectEffort(totals, parentOf, [
      { task_id: 's1', effort_override: 3 },
      { task_id: 's2', effort_override: 2 },
      { task_id: 's3', effort_override: 5 },
    ])
    expect(totals).toEqual({ p1: 5, p2: 5 })
  })

  it('adds on top of earlier slices', () => {
    const totals: Record<string, number> = { p1: 4 }
    addProjectEffort(totals, parentOf, [{ task_id: 's1', effort_override: 1 }])
    expect(totals).toEqual({ p1: 5 })
  })

  it('skips completions of tasks that are not subtasks', () => {
    const totals: Record<string, number> = {}
    addProjectEffort(totals, parentOf, [{ task_id: 'other', effort_override: 9 }])
    expect(totals).toEqual({})
  })

  it('counts a missing point value as 0 but still lists the project', () => {
    const totals: Record<string, number> = {}
    addProjectEffort(totals, parentOf, [
      { task_id: 's1', effort_override: null as unknown as number },
    ])
    expect(totals).toEqual({ p1: 0 })
  })
})
