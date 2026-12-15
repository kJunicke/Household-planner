import { describe, expect, it } from 'vitest'

import { MINI_TEAR_TILT, noteTearTransform, tearTransform } from './tearTransform'

// Die Ausdrücke, wie sie vor dem Herausziehen inline in `WallNote.vue`
// (`noteStyle`, `miniStyle`) und `DailyQuestBoard.vue` (`questStyle`) standen.
const inlineNote = (rotation: number, pull: number) =>
  pull > 0
    ? `translate(${(pull * 0.1).toFixed(1)}px, ${pull.toFixed(1)}px) rotate(${(rotation + Math.min(9, pull * 0.09)).toFixed(2)}deg)`
    : `rotate(${rotation.toFixed(2)}deg)`
const inlineMini = (pull: number) =>
  `translate(${(pull * 0.1).toFixed(1)}px, ${pull.toFixed(1)}px) rotate(${Math.min(9, pull * 0.11).toFixed(2)}deg)`
const TILT = -0.6
const inlineQuest = (pull: number) =>
  `translate(${(pull * 0.1).toFixed(1)}px, ${pull.toFixed(1)}px) rotate(${(TILT + Math.min(6, pull * 0.06)).toFixed(2)}deg)`

const pulls = [0, 0.04, 0.5, 1, 3.33, 12.75, 40, 81.9, 100, 140.25, 333]
const rotations = [-3, -2.71, -0.004, 0, 1.5, 2.999, 3]

describe('noteTearTransform', () => {
  it('in Ruhe nur die Neigung', () => {
    expect(noteTearTransform(-2.5, 0)).toBe('rotate(-2.50deg)')
  })

  it('gezogen: Verschiebung und Neigung in einer Zeichenkette, Kippen bei 9° gedeckelt', () => {
    expect(noteTearTransform(1.2, 50)).toBe('translate(5.0px, 50.0px) rotate(5.70deg)')
    expect(noteTearTransform(1.2, 200)).toBe('translate(20.0px, 200.0px) rotate(10.20deg)')
  })

  it('liefert Zeichen für Zeichen, was inline stand', () => {
    for (const rotation of rotations)
      for (const pull of pulls)
        expect(noteTearTransform(rotation, pull)).toBe(inlineNote(rotation, pull))
  })
})

describe('tearTransform', () => {
  it('Zettelchen: hängt gerade, kippt bis 9°', () => {
    expect(tearTransform(0, MINI_TEAR_TILT)).toBe('translate(0.0px, 0.0px) rotate(0.00deg)')
    expect(tearTransform(40, MINI_TEAR_TILT)).toBe('translate(4.0px, 40.0px) rotate(4.40deg)')
    for (const pull of pulls) expect(tearTransform(pull, MINI_TEAR_TILT)).toBe(inlineMini(pull))
  })

  it('Aushang einer Daily Quest: ruht bei −0,6°, kippt bis 6° dazu', () => {
    const quest = { rest: TILT, perPx: 0.06, max: 6 }
    expect(tearTransform(0, quest)).toBe('translate(0.0px, 0.0px) rotate(-0.60deg)')
    for (const pull of pulls) expect(tearTransform(pull, quest)).toBe(inlineQuest(pull))
  })
})
