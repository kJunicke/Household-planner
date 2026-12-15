import { describe, expect, it } from 'vitest'
import { clampQuantity } from './clampQuantity'

describe('clampQuantity', () => {
  it('lässt ganze Zahlen ab 1 stehen', () => {
    expect(clampQuantity(1)).toBe(1)
    expect(clampQuantity(3)).toBe(3)
    expect(clampQuantity(999)).toBe(999)
    expect(clampQuantity(5000)).toBe(5000)
  })

  it('rundet Nachkommastellen ab', () => {
    expect(clampQuantity(2.9)).toBe(2)
    expect(clampQuantity(0.5)).toBe(1)
  })

  it('macht aus leer, 0, negativ und Unsinn eine 1', () => {
    expect(clampQuantity('')).toBe(1)
    expect(clampQuantity(0)).toBe(1)
    expect(clampQuantity(-4)).toBe(1)
    expect(clampQuantity(Number.NaN)).toBe(1)
    expect(clampQuantity(undefined)).toBe(1)
    expect(clampQuantity(null)).toBe(1)
    expect(clampQuantity('abc')).toBe(1)
  })

  it('liest Zahlen aus Text, wie ein `v-model.number`-Feld sie liefern kann', () => {
    expect(clampQuantity('4')).toBe(4)
    expect(clampQuantity('4.7')).toBe(4)
  })
})
