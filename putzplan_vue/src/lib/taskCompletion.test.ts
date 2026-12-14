import { describe, expect, it } from 'vitest'

import type { Task } from '@/types/Task'

import { applyCompletion, completeTaskRequest, snapshotOf } from './taskCompletion'

const NOW = '2026-12-15T08:00:00.000Z'
const BEFORE = '2026-12-01T08:00:00.000Z'

const task = (overrides: Partial<Task> = {}): Task => ({
  task_id: 't',
  household_id: 'h1',
  title: 'Bad putzen',
  effort: 3,
  task_type: 'recurring',
  recurrence_days: 7,
  completed: false,
  last_completed_at: BEFORE,
  postponed_until: null,
  assigned_to: null,
  assignment_permanent: false,
  parent_task_id: null,
  order_index: 0,
  subtask_points_mode: 'deduct',
  emphasis_level: 0,
  project_saying_index: 0,
  deleted_at: null,
  ...overrides,
})

const sub = (task_id: string, overrides: Partial<Task> = {}): Task =>
  task({ task_id, parent_task_id: 't', completed: true, effort: 1, ...overrides })

describe('applyCompletion', () => {
  it('marks a recurring task completed and stamps the time', () => {
    const t = task()
    applyCompletion(t, [], { now: NOW })
    expect(t.completed).toBe(true)
    expect(t.last_completed_at).toBe(NOW)
  })

  it('leaves a daily task open but still stamps the time', () => {
    const t = task({ task_type: 'daily' })
    applyCompletion(t, [], { now: NOW })
    expect(t.completed).toBe(false)
    expect(t.last_completed_at).toBe(NOW)
  })

  it('ticks a checklist subtask off, even under a daily parent type', () => {
    const t = task({ parent_task_id: 'p', subtask_points_mode: 'checklist', task_type: 'daily' })
    applyCompletion(t, [], { now: NOW })
    expect(t.completed).toBe(true)
  })

  it('does not tick a daily checklist subtask off when points are overridden', () => {
    const t = task({ parent_task_id: 'p', subtask_points_mode: 'checklist', task_type: 'daily' })
    applyCompletion(t, [], { now: NOW, effortOverride: 2 })
    expect(t.completed).toBe(false)
  })

  it('clears a postponement', () => {
    const t = task({ completed: true, postponed_until: '2026-12-20' })
    applyCompletion(t, [], { now: NOW })
    expect(t.postponed_until).toBeNull()
  })

  it('clears a temporary assignment and keeps a permanent one', () => {
    const temporary = task({ assigned_to: 'anna' })
    applyCompletion(temporary, [], { now: NOW })
    expect(temporary.assigned_to).toBeNull()

    const permanent = task({ assigned_to: 'anna', assignment_permanent: true })
    applyCompletion(permanent, [], { now: NOW })
    expect(permanent.assigned_to).toBe('anna')
  })

  it('resets the emphasis on every task type except projects', () => {
    for (const task_type of ['recurring', 'daily', 'one-time'] as const) {
      const t = task({ task_type, emphasis_level: 2 })
      applyCompletion(t, [], { now: NOW })
      expect(t.emphasis_level).toBe(0)
    }
    const project = task({ task_type: 'project', emphasis_level: 2 })
    applyCompletion(project, [], { now: NOW })
    expect(project.emphasis_level).toBe(2)
  })

  it('judges the emphasis by its own type, not the parent: a daily subtask of a project loses it', () => {
    const t = task({ parent_task_id: 'p', task_type: 'daily', emphasis_level: 1 })
    applyCompletion(t, [], { now: NOW })
    expect(t.emphasis_level).toBe(0)
  })

  it('reopens every subtask of a parent and snapshots them after the parent', () => {
    const t = task()
    const a = sub('a')
    const b = sub('b', { completed: false })
    const { snapshot } = applyCompletion(t, [a, b], { now: NOW })
    expect(a.completed).toBe(false)
    expect(b.completed).toBe(false)
    expect(snapshot.map((s) => s.task_id)).toEqual(['t', 'a', 'b'])
    expect(snapshot[1].completed).toBe(true)
  })

  it('leaves subtasks of a subtask alone', () => {
    const t = task({ parent_task_id: 'p' })
    const child = sub('c', { parent_task_id: 't' })
    const { snapshot } = applyCompletion(t, [child], { now: NOW })
    expect(child.completed).toBe(true)
    expect(snapshot).toHaveLength(1)
  })

  it('snapshots the task as it was before', () => {
    const t = task({
      completed: true,
      postponed_until: '2026-12-20',
      assigned_to: 'anna',
      emphasis_level: 1,
      effort: null,
    })
    const { snapshot } = applyCompletion(t, [], { now: NOW, standardPoints: 4 })
    expect(snapshot[0]).toEqual({
      task_id: 't',
      completed: true,
      last_completed_at: BEFORE,
      postponed_until: '2026-12-20',
      assigned_to: 'anna',
      emphasis_level: 1,
      effort: null,
    })
  })

  it('rates an unrated task with the standard points', () => {
    const t = task({ effort: null })
    const { rated } = applyCompletion(t, [], { now: NOW, standardPoints: 4 })
    expect(rated).toBe(true)
    expect(t.effort).toBe(4)
  })

  it('does not rate a rated task again', () => {
    const t = task({ effort: 3 })
    const { rated } = applyCompletion(t, [], { now: NOW, standardPoints: 4 })
    expect(rated).toBe(false)
    expect(t.effort).toBe(3)
  })
})

describe('snapshotOf', () => {
  it('takes exactly the fields a completion touches', () => {
    expect(Object.keys(snapshotOf(task())).sort()).toEqual([
      'assigned_to',
      'completed',
      'effort',
      'emphasis_level',
      'last_completed_at',
      'postponed_until',
      'task_id',
    ])
  })
})

describe('completeTaskRequest', () => {
  it('sends only the task id when nothing else is said', () => {
    expect(completeTaskRequest('t', {}, false)).toEqual({ taskId: 't' })
  })

  it('sends an override of 0 and a note as written', () => {
    expect(
      completeTaskRequest('t', { effortOverride: 0, completionNote: ' Fenster ' }, false),
    ).toEqual({ taskId: 't', effortOverride: 0, completionNote: ' Fenster ' })
  })

  it('leaves out a blank note', () => {
    expect(completeTaskRequest('t', { completionNote: '   ' }, false)).toEqual({ taskId: 't' })
  })

  it('sends the standard points only when the completion rated the task', () => {
    expect(completeTaskRequest('t', { standardPoints: 4 }, false)).toEqual({ taskId: 't' })
    expect(completeTaskRequest('t', { standardPoints: 4 }, true)).toEqual({
      taskId: 't',
      standardPoints: 4,
    })
  })
})
