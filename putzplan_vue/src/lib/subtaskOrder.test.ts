import { describe, expect, it } from 'vitest'
import { moveSubtask } from './subtaskOrder'

const rows = (...pairs: [string, number][]) =>
  pairs.map(([task_id, order_index]) => ({ task_id, order_index }))

describe('moveSubtask', () => {
  it('swaps a subtask with the one above it', () => {
    expect(moveSubtask(rows(['a', 1], ['b', 2], ['c', 3]), 'b', -1)).toEqual([
      { task_id: 'b', order_index: 1 },
      { task_id: 'a', order_index: 2 },
    ])
  })

  it('swaps a subtask with the one below it', () => {
    expect(moveSubtask(rows(['a', 1], ['b', 2], ['c', 3]), 'b', 1)).toEqual([
      { task_id: 'c', order_index: 2 },
      { task_id: 'b', order_index: 3 },
    ])
  })

  it('changes nothing at the ends of the list', () => {
    expect(moveSubtask(rows(['a', 1], ['b', 2]), 'a', -1)).toEqual([])
    expect(moveSubtask(rows(['a', 1], ['b', 2]), 'b', 1)).toEqual([])
  })

  it('changes nothing for an unknown subtask', () => {
    expect(moveSubtask(rows(['a', 1]), 'x', 1)).toEqual([])
  })

  // Ältere Unteraufgaben tragen alle order_index 0; ein Tausch gleicher Zahlen bewegte nichts.
  it('numbers the list afresh when indexes repeat', () => {
    expect(moveSubtask(rows(['a', 0], ['b', 0], ['c', 0]), 'c', -1)).toEqual([
      { task_id: 'a', order_index: 1 },
      { task_id: 'c', order_index: 2 },
      { task_id: 'b', order_index: 3 },
    ])
  })
})
