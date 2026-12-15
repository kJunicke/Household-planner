import { describe, expect, it } from 'vitest'

import type { Task, TaskCompletion } from '@/types/Task'

import { optimisticCompletionOf } from './completionHistory'
import { applyListOp, completionInsertOp, taskEventOutcome } from './taskRealtime'

const task = (task_id: string, overrides: Partial<Task> = {}): Task => ({
  task_id,
  household_id: 'h1',
  title: task_id,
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
  project_saying_index: 0,
  deleted_at: null,
  ...overrides,
})

const notInFlight = () => false
const inFlight = () => true
const event = (eventType: string, row: Task) => ({ eventType, new: row, old: row })

describe('taskEventOutcome', () => {
  it('adds an inserted task and notes it', () => {
    const row = task('b')
    expect(taskEventOutcome([task('a')], event('INSERT', row), notInFlight)).toEqual({
      note: { id: 'b', change: { kind: 'upsert', row } },
      op: { kind: 'push', row },
    })
  })

  it('does not add an inserted task twice, but still notes it', () => {
    const row = task('a', { title: 'neu' })
    expect(taskEventOutcome([task('a')], event('INSERT', row), notInFlight)).toEqual({
      note: { id: 'a', change: { kind: 'upsert', row } },
      op: { kind: 'none' },
    })
  })

  it('keeps a quick task off the wall: it arrives deleted', () => {
    const row = task('q', { deleted_at: '2026-12-15T08:00:00Z' })
    expect(taskEventOutcome([], event('INSERT', row), notInFlight)).toEqual({
      note: { id: 'q', change: { kind: 'remove' } },
      op: { kind: 'none' },
    })
  })

  it('replaces an updated task in place', () => {
    const row = task('b', { completed: true })
    expect(taskEventOutcome([task('a'), task('b')], event('UPDATE', row), notInFlight)).toEqual({
      note: { id: 'b', change: { kind: 'upsert', row } },
      op: { kind: 'replace', index: 1, row },
    })
  })

  it('adds a restored task that the list does not have', () => {
    const row = task('r')
    expect(taskEventOutcome([task('a')], event('UPDATE', row), notInFlight).op).toEqual({
      kind: 'push',
      row,
    })
  })

  it('ignores the echo of an update while its own mutation is in flight, without a note', () => {
    expect(taskEventOutcome([task('a')], event('UPDATE', task('a')), inFlight)).toEqual({
      note: null,
      op: { kind: 'none' },
    })
  })

  it('removes a soft-deleted task even while a mutation is in flight', () => {
    const row = task('a', { deleted_at: '2026-12-15T08:00:00Z' })
    expect(taskEventOutcome([task('a')], event('UPDATE', row), inFlight)).toEqual({
      note: { id: 'a', change: { kind: 'remove' } },
      op: { kind: 'remove', id: 'a' },
    })
  })

  it('removes a hard-deleted task by the id in `old`', () => {
    const outcome = taskEventOutcome(
      [task('a')],
      { eventType: 'DELETE', new: {} as Task, old: { task_id: 'a' } },
      inFlight,
    )
    expect(outcome).toEqual({
      note: { id: 'a', change: { kind: 'remove' } },
      op: { kind: 'remove', id: 'a' },
    })
  })

  it('does nothing for another event type', () => {
    expect(taskEventOutcome([], event('TRUNCATE', task('a')), notInFlight)).toEqual({
      note: null,
      op: { kind: 'none' },
    })
  })
})

const completion = (overrides: Partial<TaskCompletion> = {}): TaskCompletion => ({
  completion_id: 'c1',
  task_id: 't',
  user_id: 'anna',
  completed_at: '2026-12-15T08:00:00Z',
  effort_override: 3,
  completion_note: null,
  ...overrides,
})

describe('completionInsertOp', () => {
  it('adds a new completion', () => {
    const row = completion()
    expect(completionInsertOp([], row)).toEqual({ kind: 'push', row })
  })

  it('ignores a completion that is already there', () => {
    expect(completionInsertOp([completion()], completion())).toEqual({ kind: 'none' })
  })

  it('replaces the own optimistic completion of the same task and user', () => {
    const optimistic = optimisticCompletionOf({
      clientMutationId: 'm1',
      taskId: 't',
      userId: 'anna',
      now: '2026-12-15T08:00:00Z',
      effort: 3,
    })
    const row = completion()
    expect(completionInsertOp([completion({ completion_id: 'c0' }), optimistic], row)).toEqual({
      kind: 'replace',
      index: 1,
      row,
    })
  })

  it('does not take a confirmed completion of the same task for the optimistic one', () => {
    const row = completion({ completion_id: 'c2' })
    expect(completionInsertOp([completion()], row)).toEqual({ kind: 'push', row })
  })

  it('leaves the optimistic completion of another member alone', () => {
    const optimistic = optimisticCompletionOf({
      clientMutationId: 'm1',
      taskId: 't',
      userId: 'ben',
      now: '2026-12-15T08:00:00Z',
      effort: 3,
    })
    const row = completion()
    expect(completionInsertOp([optimistic], row)).toEqual({ kind: 'push', row })
  })
})

describe('applyListOp', () => {
  const keyOf = (t: Task) => t.task_id

  it('pushes and replaces in place, keeping the same array', () => {
    const list = { value: [task('a')] }
    const before = list.value
    applyListOp(list, { kind: 'push', row: task('b') }, keyOf)
    applyListOp(list, { kind: 'replace', index: 0, row: task('a', { title: 'neu' }) }, keyOf)
    expect(list.value).toBe(before)
    expect(list.value.map((t) => t.title)).toEqual(['neu', 'b'])
  })

  it('removes by filtering into a new array', () => {
    const list = { value: [task('a'), task('b')] }
    const before = list.value
    applyListOp(list, { kind: 'remove', id: 'a' }, keyOf)
    expect(list.value).not.toBe(before)
    expect(list.value.map(keyOf)).toEqual(['b'])
  })

  it('changes nothing for `none`', () => {
    const list = { value: [task('a')] }
    const before = list.value
    applyListOp(list, { kind: 'none' }, keyOf)
    expect(list.value).toBe(before)
    expect(list.value).toHaveLength(1)
  })
})
