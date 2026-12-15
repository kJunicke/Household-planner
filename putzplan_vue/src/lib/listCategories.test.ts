import { describe, expect, it } from 'vitest'

import type { CategoryRow } from '@/types/CategoryRow'

import { preferRealRows, suggestCategory } from './listCategories'

const row = (category_id: string, name: string, sort_order = 0): CategoryRow => ({
  category_id,
  household_id: 'hh',
  list_id: 'L1',
  name,
  sort_order,
  created_at: '2026-01-01',
})

interface Item {
  list_id: string
  name: string
  category: string | null
  created_at: string
  last_purchased_at?: string | null
}

const item = (overrides: Partial<Item>): Item => ({
  list_id: 'L1',
  name: 'Milch',
  category: null,
  created_at: '2026-01-01',
  ...overrides,
})

describe('suggestCategory', () => {
  const byCreated = (i: Item) => i.created_at

  it('nimmt die jüngste Verwendung in der aktuellen Liste', () => {
    const items = [
      item({ category: 'Kühlregal', created_at: '2026-01-01' }),
      item({ category: 'Frisch', created_at: '2026-02-01' }),
      item({ list_id: 'L2', category: 'Anderswo', created_at: '2026-03-01' }),
    ]
    expect(suggestCategory(items, ' milch ', 'L1', byCreated)).toBe('Frisch')
  })

  it('fällt auf die jüngste Verwendung in einer anderen Liste zurück', () => {
    const items = [
      item({ list_id: 'L2', category: 'Alt', created_at: '2026-01-01' }),
      item({ list_id: 'L3', category: 'Neu', created_at: '2026-02-01' }),
      item({ list_id: 'L1', category: null, created_at: '2026-03-01' }),
    ]
    expect(suggestCategory(items, 'Milch', 'L1', byCreated)).toBe('Neu')
  })

  it('liefert null für einen leeren oder unbekannten Namen', () => {
    const items = [item({ category: 'Frisch' })]
    expect(suggestCategory(items, '  ', 'L1', byCreated)).toBeNull()
    expect(suggestCategory(items, 'Brot', 'L1', byCreated)).toBeNull()
  })

  it('ordnet nach dem Schlüssel, den der Aufrufer wählt', () => {
    const items = [
      item({ category: 'Neu angelegt', created_at: '2026-03-01', last_purchased_at: null }),
      item({
        category: 'Zuletzt gekauft',
        created_at: '2026-01-01',
        last_purchased_at: '2026-04-01',
      }),
    ]
    expect(suggestCategory(items, 'Milch', 'L1', (i) => i.last_purchased_at ?? i.created_at)).toBe(
      'Zuletzt gekauft',
    )
    expect(suggestCategory(items, 'Milch', 'L1', byCreated)).toBe('Neu angelegt')
  })
})

describe('preferRealRows', () => {
  it('behält je Namen eine Zeile, die echte schlägt die temp-Zeile', () => {
    const sorted = [row('temp_1', 'Bad', 0), row('c1', 'bad', 1), row('c2', 'Küche', 2)]
    expect(preferRealRows(sorted).map((r) => r.category_id)).toEqual(['c1', 'c2'])
  })

  it('lässt bei zwei echten oder zwei temp-Zeilen die erste stehen', () => {
    expect(preferRealRows([row('c1', 'Bad'), row('c2', 'BAD')]).map((r) => r.category_id)).toEqual([
      'c1',
    ])
    expect(
      preferRealRows([row('temp_1', 'Bad'), row('temp_2', 'bad')]).map((r) => r.category_id),
    ).toEqual(['temp_1'])
  })

  it('eine spätere temp-Zeile verdrängt die echte nicht', () => {
    const sorted = [row('c1', 'Bad'), row('temp_1', 'Bad')]
    expect(preferRealRows(sorted).map((r) => r.category_id)).toEqual(['c1'])
  })
})
