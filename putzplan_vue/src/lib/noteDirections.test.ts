import { describe, expect, it } from 'vitest'

import {
  LOOSE_DEAD_DIRECTIONS,
  noteDirectionAction,
  subtaskDeadDirections,
  subtaskDirectionAction,
} from './noteDirections'

const DIRECTIONS = ['up', 'down', 'left', 'right'] as const

/** Alle vier Richtungen auf einmal: `{ up, down, left, right }`. */
const allOf = <T>(fn: (direction: (typeof DIRECTIONS)[number]) => T) =>
  Object.fromEntries(DIRECTIONS.map((d) => [d, fn(d)]))

describe('noteDirectionAction', () => {
  const note = { isProject: false, loose: false, unrated: false }

  it('am Zettel: oben verschieben, unten abreißen, links zuweisen, rechts Aufwand anpassen', () => {
    expect(allOf((d) => noteDirectionAction(d, note))).toEqual({
      up: 'postpone',
      down: 'tear',
      left: 'assign',
      right: 'complete',
    })
  })

  it('ohne `loose` wie ein angepinnter Zettel', () => {
    expect(noteDirectionAction('up', { isProject: false, unrated: false })).toBe('postpone')
  })

  it('unbewertet ist auch rechts das erste Bewerten', () => {
    expect(allOf((d) => noteDirectionAction(d, { ...note, unrated: true }))).toEqual({
      up: 'postpone',
      down: 'tear',
      left: 'assign',
      right: 'tear',
    })
  })

  it('am losen Zettel wird nicht verschoben — genau die Richtung, die der Kranz auslässt', () => {
    expect(allOf((d) => noteDirectionAction(d, { ...note, loose: true }))).toEqual({
      up: 'none',
      down: 'tear',
      left: 'assign',
      right: 'complete',
    })
    expect(LOOSE_DEAD_DIRECTIONS).toEqual(['up'])
  })

  it('am Projekt öffnet nur unten etwas: das Arbeitsfenster', () => {
    for (const loose of [false, true])
      for (const unrated of [false, true])
        expect(allOf((d) => noteDirectionAction(d, { isProject: true, loose, unrated }))).toEqual({
          up: 'none',
          down: 'project-work',
          left: 'none',
          right: 'none',
        })
  })
})

describe('subtaskDeadDirections', () => {
  const sub = { completed: false, subtask_points_mode: 'bonus' as const, effort: 2 }

  it('abgehakt ist es fertig — nur, wo der Elternteil Fortschritt kennt', () => {
    expect(subtaskDeadDirections({ ...sub, completed: true }, true)).toEqual(['down', 'right'])
    expect(subtaskDeadDirections({ ...sub, completed: true }, false)).toEqual([])
  })

  it('eine Checkliste hat keine Punkte zum Anpassen', () => {
    expect(subtaskDeadDirections({ ...sub, subtask_points_mode: 'checklist' }, true)).toEqual([
      'right',
    ])
    expect(
      subtaskDeadDirections({ ...sub, subtask_points_mode: 'checklist', completed: true }, true),
    ).toEqual(['down', 'right'])
  })

  it('sonst sind alle Richtungen offen', () => {
    expect(subtaskDeadDirections(sub, true)).toEqual([])
    expect(subtaskDeadDirections({ ...sub, subtask_points_mode: 'deduct' }, false)).toEqual([])
  })
})

describe('subtaskDirectionAction', () => {
  const sub = { completed: false, subtask_points_mode: 'deduct' as const, effort: 2 }

  it('am Zettelchen ist oben bearbeiten', () => {
    expect(allOf((d) => subtaskDirectionAction(d, sub, true))).toEqual({
      up: 'edit',
      down: 'tear',
      left: 'assign',
      right: 'complete',
    })
  })

  it('unbewertet ist auch rechts das erste Bewerten', () => {
    expect(subtaskDirectionAction('right', { ...sub, effort: null }, true)).toBe('tear')
  })

  it('tote Richtungen tun nichts, auch unbewertet', () => {
    expect(allOf((d) => subtaskDirectionAction(d, { ...sub, completed: true }, true))).toEqual({
      up: 'edit',
      down: 'none',
      left: 'assign',
      right: 'none',
    })
    expect(
      subtaskDirectionAction(
        'right',
        { ...sub, subtask_points_mode: 'checklist', effort: null },
        true,
      ),
    ).toBe('none')
  })

  it('am täglichen Zettel bleibt ein erledigtes Zettelchen abreißbar', () => {
    expect(allOf((d) => subtaskDirectionAction(d, { ...sub, completed: true }, false))).toEqual({
      up: 'edit',
      down: 'tear',
      left: 'assign',
      right: 'complete',
    })
  })
})
