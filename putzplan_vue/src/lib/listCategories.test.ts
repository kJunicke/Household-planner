import { describe, expect, it } from 'vitest'

import type { CategoryRow } from '@/types/CategoryRow'
import type { PendingMutation } from '@/types/PendingMutation'

import {
  mergeLoadedCategories,
  preferRealRows,
  replaceTempRow,
  rowsInCategory,
  suggestCategory,
} from './listCategories'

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

describe('replaceTempRow', () => {
  it('tauscht die temp-Zeile gegen die echte, hinten angestellt, mit dem lokalen Namen', () => {
    const rows = [row('temp_1', 'Badezimmer', 0), row('c2', 'Küche', 1)]
    const next = replaceTempRow(rows, 'temp_1', row('c1', 'Bad', 0))
    expect(next?.map((r) => [r.category_id, r.name])).toEqual([
      ['c2', 'Küche'],
      ['c1', 'Badezimmer'],
    ])
  })

  it('ersetzt eine schon per Realtime eingefügte echte Zeile, statt sie doppelt zu führen', () => {
    const rows = [row('c1', 'Bad', 0), row('temp_1', 'Bad', 0), row('c2', 'Küche', 1)]
    const next = replaceTempRow(rows, 'temp_1', row('c1', 'Bad', 0))
    expect(next?.map((r) => r.category_id)).toEqual(['c2', 'c1'])
  })

  it('liefert null, wenn die temp-Zeile offline schon wieder gelöscht wurde', () => {
    expect(replaceTempRow([row('c2', 'Küche')], 'temp_1', row('c1', 'Bad'))).toBeNull()
  })
})

describe('mergeLoadedCategories', () => {
  const queued = (categoryId: string): PendingMutation => ({
    queueId: `q-${categoryId}`,
    operation: 'update',
    payload: { entity: 'category', categoryId, updates: { name: 'Neu' } },
    timestamp: 0,
    retries: 0,
  })

  it('nimmt den Serverstand und hängt die temp-Zeilen an', () => {
    const current = [row('c1', 'Alt'), row('temp_1', 'Offline')]
    const loaded = [row('c1', 'Server'), row('c2', 'Fremd')]
    expect(mergeLoadedCategories(loaded, current, []).map((r) => [r.category_id, r.name])).toEqual([
      ['c1', 'Server'],
      ['c2', 'Fremd'],
      ['temp_1', 'Offline'],
    ])
  })

  it('hält eine Zeile mit wartender Umbenennung lokal und eine wartend gelöschte fern', () => {
    const current = [row('c1', 'Lokal umbenannt')]
    const loaded = [row('c1', 'Server'), row('c3', 'Lokal gelöscht')]
    const merged = mergeLoadedCategories(loaded, current, [queued('c1'), queued('c3')])
    expect(merged.map((r) => [r.category_id, r.name])).toEqual([['c1', 'Lokal umbenannt']])
  })
})

describe('rowsInCategory', () => {
  it('findet die Einträge der Liste mit diesem Namen, ohne Rücksicht auf Schreibweise', () => {
    const items = [
      item({ name: 'a', category: 'Bad' }),
      item({ name: 'b', category: ' bad ' }),
      item({ name: 'c', category: 'Küche' }),
      item({ name: 'd', category: null }),
      item({ name: 'e', list_id: 'L2', category: 'Bad' }),
    ]
    expect(rowsInCategory(items, 'L1', 'BAD').map((i) => i.name)).toEqual(['a', 'b'])
  })

  it('ein leerer Name trifft die Unkategorisierten', () => {
    const items = [item({ name: 'a', category: null }), item({ name: 'b', category: 'Bad' })]
    expect(rowsInCategory(items, 'L1', '').map((i) => i.name)).toEqual(['a'])
  })
})
