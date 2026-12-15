import { describe, expect, it } from 'vitest'
import {
  availableSubtaskModes,
  deductSum,
  deductOverflows,
  deductBudgetLeft,
  deductWouldOverflow,
} from './subtaskModes'

describe('availableSubtaskModes', () => {
  it('allows only checklist and bonus under a project', () => {
    expect(availableSubtaskModes('project')).toEqual(['checklist', 'bonus'])
  })

  it('allows only bonus under a daily task', () => {
    expect(availableSubtaskModes('daily')).toEqual(['bonus'])
  })

  it('allows every mode under recurring and one-time tasks', () => {
    expect(availableSubtaskModes('recurring')).toEqual(['checklist', 'deduct', 'bonus'])
    expect(availableSubtaskModes('one-time')).toEqual(['checklist', 'deduct', 'bonus'])
  })
})

describe('deductSum', () => {
  it('adds up only deduct subtasks and counts unrated ones as 0', () => {
    expect(
      deductSum([
        { subtask_points_mode: 'deduct', effort: 2 },
        { subtask_points_mode: 'bonus', effort: 5 },
        { subtask_points_mode: 'checklist', effort: 4 },
        { subtask_points_mode: 'deduct', effort: null },
        { subtask_points_mode: 'deduct', effort: 3 },
      ]),
    ).toBe(5)
  })

  it('is 0 without subtasks', () => {
    expect(deductSum([])).toBe(0)
  })
})

describe('deductBudgetLeft', () => {
  it('is the parent effort minus the deduct sum, and may go negative', () => {
    expect(deductBudgetLeft(5, 3)).toBe(2)
    expect(deductBudgetLeft(5, 7)).toBe(-2)
  })

  it('counts an unrated parent as 0', () => {
    expect(deductBudgetLeft(null, 3)).toBe(-3)
  })
})

describe('deductOverflows', () => {
  it('is true only when the sum exceeds the parent effort', () => {
    expect(deductOverflows(5, 6)).toBe(true)
    expect(deductOverflows(5, 5)).toBe(false)
    expect(deductOverflows(5, 0)).toBe(false)
  })

  it('never warns for an unrated parent', () => {
    expect(deductOverflows(null, 6)).toBe(false)
  })
})

describe('deductWouldOverflow', () => {
  it('warns when a new deduct subtask would push the sum over the parent effort', () => {
    expect(deductWouldOverflow('deduct', 3, 5, 3)).toBe(true)
    expect(deductWouldOverflow('deduct', 2, 5, 3)).toBe(false)
  })

  it('counts a not yet chosen effort as 0', () => {
    expect(deductWouldOverflow('deduct', null, 5, 5)).toBe(false)
    expect(deductWouldOverflow('deduct', null, 5, 6)).toBe(true)
  })

  it('never warns for other modes or an unrated parent', () => {
    expect(deductWouldOverflow('bonus', 9, 5, 3)).toBe(false)
    expect(deductWouldOverflow('checklist', 9, 5, 3)).toBe(false)
    expect(deductWouldOverflow('deduct', 9, null, 3)).toBe(false)
  })
})
