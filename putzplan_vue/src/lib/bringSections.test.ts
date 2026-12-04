import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createBringSections } from './bringSections'

const thing = (id: string, total: number, need: number) => ({
  id,
  total,
  need,
  complete: total >= need,
})

describe('Abschnitte „Fehlt noch“ und „Vollständig“', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('ordnet beim Öffnen einer Liste alles sofort ein', () => {
    const sections = createBringSections()
    sections.open([thing('kuchen', 1, 1), thing('salat', 1, 3)])
    expect(sections.isDown('kuchen')).toBe(true)
    expect(sections.isDown('salat')).toBe(false)
  })

  it('lässt eine Zeile bei schnellen Tipps stehen, auch wenn sie dabei vollständig wird', () => {
    const sections = createBringSections()
    sections.open([thing('becher', 0, 3)])
    for (let total = 1; total <= 5; total++) {
      sections.update([thing('becher', total, 3)])
      vi.advanceTimersByTime(2000)
      expect(sections.isDown('becher')).toBe(false)
    }
    vi.advanceTimersByTime(499)
    expect(sections.isDown('becher')).toBe(false)
    vi.advanceTimersByTime(1)
    expect(sections.isDown('becher')).toBe(true)
  })

  it('holt eine Zeile genauso verzögert wieder hoch', () => {
    const sections = createBringSections()
    sections.open([thing('kuchen', 1, 1)])
    sections.update([thing('kuchen', 0, 1)])
    expect(sections.isDown('kuchen')).toBe(true)
    vi.advanceTimersByTime(2500)
    expect(sections.isDown('kuchen')).toBe(false)
  })

  it('wird durch Tipps an einer anderen Sache nicht aufgehalten', () => {
    const sections = createBringSections()
    sections.open([thing('kuchen', 0, 1), thing('becher', 0, 20)])
    sections.update([thing('kuchen', 1, 1), thing('becher', 0, 20)])
    vi.advanceTimersByTime(2000)
    sections.update([thing('kuchen', 1, 1), thing('becher', 1, 20)])
    vi.advanceTimersByTime(500)
    expect(sections.isDown('kuchen')).toBe(true)
  })

  it('zeigt eine neue Sache erst oben, auch wenn sie schon zugesagt ist', () => {
    const sections = createBringSections()
    sections.open([])
    sections.update([thing('baguette', 2, 2)])
    expect(sections.isDown('baguette')).toBe(false)
    vi.advanceTimersByTime(2500)
    expect(sections.isDown('baguette')).toBe(true)
  })

  it('lässt eine Zeile an ihrem Platz, solange ihr Fenster offen ist', () => {
    const sections = createBringSections()
    sections.open([thing('becher', 0, 20)])
    sections.hold('becher')
    sections.update([thing('becher', 20, 20)])
    vi.advanceTimersByTime(60_000)
    expect(sections.isDown('becher')).toBe(false)
    sections.hold(null)
    vi.advanceTimersByTime(2499)
    expect(sections.isDown('becher')).toBe(false)
    vi.advanceTimersByTime(1)
    expect(sections.isDown('becher')).toBe(true)
  })
})
