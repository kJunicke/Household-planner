import { describe, expect, it } from 'vitest'

import type { Task } from '@/types/Task'

import { applyStampTap, stampPatchOf } from './emphasisCycle'

const task = (overrides: Partial<Task> = {}): Task => ({
  task_id: 't',
  household_id: 'h1',
  title: 'Keller',
  effort: 3,
  task_type: 'recurring',
  recurrence_days: 7,
  completed: false,
  last_completed_at: null,
  postponed_until: null,
  assigned_to: null,
  assignment_permanent: false,
  parent_task_id: null,
  order_index: 0,
  subtask_points_mode: 'deduct',
  emphasis_level: 0,
  project_saying_index: 5,
  deleted_at: null,
  ...overrides,
})

const noDraw = () => {
  throw new Error('must not draw')
}

describe('applyStampTap', () => {
  it('cycles 0 → 1 → 2 → 0', () => {
    const t = task()
    applyStampTap(t, noDraw)
    expect(t.emphasis_level).toBe(1)
    applyStampTap(t, noDraw)
    expect(t.emphasis_level).toBe(2)
    applyStampTap(t, noDraw)
    expect(t.emphasis_level).toBe(0)
  })

  it('returns the state before the tap', () => {
    const t = task({ emphasis_level: 1 })
    expect(applyStampTap(t, noDraw)).toEqual({
      task_id: 't',
      emphasis_level: 1,
      project_saying_index: 5,
    })
  })

  it('draws a new saying when a project stack is cleared, from the stored slot', () => {
    const t = task({ task_type: 'project', emphasis_level: 2, project_saying_index: 5 })
    const seen: (number | null)[] = []
    const snapshot = applyStampTap(t, (slot) => {
      seen.push(slot)
      return 9
    })
    expect(seen).toEqual([5])
    expect(t.emphasis_level).toBe(0)
    expect(t.project_saying_index).toBe(9)
    expect(snapshot.project_saying_index).toBe(5)
  })

  it('keeps the saying while a project stack grows', () => {
    const t = task({ task_type: 'project', emphasis_level: 0 })
    applyStampTap(t, noDraw)
    applyStampTap(t, noDraw)
    expect(t.project_saying_index).toBe(5)
  })

  it('never draws on a task that is not a project', () => {
    const t = task({ task_type: 'daily', emphasis_level: 2 })
    applyStampTap(t, noDraw)
    expect(t.project_saying_index).toBe(5)
  })
})

describe('stampPatchOf', () => {
  it('writes only the level on a task that is not a project', () => {
    expect(stampPatchOf(task({ emphasis_level: 2 }))).toEqual({ emphasis_level: 2 })
  })

  it('writes level and saying on a project', () => {
    expect(stampPatchOf(task({ task_type: 'project', emphasis_level: 0 }))).toEqual({
      emphasis_level: 0,
      project_saying_index: 5,
    })
  })
})
