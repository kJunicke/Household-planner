import { describe, expect, it } from 'vitest'
import { nameSuggestions } from './nameSuggestions'

const items = (...names: string[]) => names.map((name) => ({ name }))

describe('nameSuggestions', () => {
  it('schlägt bei leerer oder nur aus Leerzeichen bestehender Eingabe nichts vor', () => {
    const all = items('Milch', 'Mehl')
    expect(nameSuggestions('', all)).toEqual([])
    expect(nameSuggestions('   ', all)).toEqual([])
  })

  it('findet Teilwörter ohne Rücksicht auf Groß-/Kleinschreibung und Rand-Leerzeichen', () => {
    const all = items('Milch', 'Hafermilch', 'Mehl', 'Butter')
    expect(nameSuggestions('  MILCH ', all)).toEqual(['Milch', 'Hafermilch'])
    expect(nameSuggestions('m', all)).toEqual(['Milch', 'Hafermilch', 'Mehl'])
  })

  it('nennt jeden Namen einmal, in der ersten Schreibweise und ohne Rand-Leerzeichen', () => {
    const all = items(' milch ', 'Milch', 'MILCH', 'Milchreis')
    expect(nameSuggestions('milch', all)).toEqual(['milch', 'Milchreis'])
  })

  it('hält die Reihenfolge der Einträge und hört nach fünf auf', () => {
    const all = items('a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7')
    expect(nameSuggestions('a', all)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5'])
  })

  it('zählt nur verschiedene Namen auf die fünf an, Dubletten nicht', () => {
    const all = items('a1', 'A1', 'a2', 'a2 ', 'a3', 'a4', 'a5', 'a6')
    expect(nameSuggestions('a', all)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5'])
  })

  it('lässt Namen aus, die in der Kategorie schon stehen, gleich wie geschrieben', () => {
    const all = items('Milch', 'Hafermilch', 'Milchreis')
    expect(nameSuggestions('milch', all, items(' MILCH', 'milchreis'))).toEqual(['Hafermilch'])
  })

  it('füllt nach ausgelassenen Namen bis fünf auf', () => {
    const all = items('a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7')
    expect(nameSuggestions('a', all, items('a2', 'a4'))).toEqual(['a1', 'a3', 'a5', 'a6', 'a7'])
  })
})
