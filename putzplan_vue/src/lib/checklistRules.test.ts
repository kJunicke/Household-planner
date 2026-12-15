import { describe, expect, it } from 'vitest'

import type { ChecklistItem, ChecklistList } from '@/types/Checklist'

import {
  decrementPatch,
  importRows,
  importSources,
  incrementPatch,
  quantityPatch,
} from './checklistRules'

let n = 0
const item = (overrides: Partial<ChecklistItem> = {}): ChecklistItem => ({
  item_id: `i${n++}`,
  list_id: 'L1',
  name: 'Zahnbürste',
  category: 'Bad',
  quantity: 1,
  packed_count: 0,
  packed: false,
  created_at: '2026-01-01T00:00:00Z',
  created_by: 'u1',
  ...overrides,
})

const list = (list_id: string, name: string, created_at: string): ChecklistList => ({
  list_id,
  household_id: 'hh',
  name,
  icon: null,
  notes: null,
  created_at,
  created_by: 'u1',
})

describe('incrementPatch', () => {
  it('zählt eins hoch und lässt „erledigt", solange die Menge nicht voll ist', () => {
    expect(incrementPatch({ packed_count: 0, quantity: 3, packed: false })).toEqual({
      packed_count: 1,
      packed: false,
    })
  })

  it('setzt beim Erreichen der Menge „erledigt"', () => {
    expect(incrementPatch({ packed_count: 2, quantity: 3, packed: false })).toEqual({
      packed_count: 3,
      packed: true,
    })
  })

  it('nimmt ein schon gesetztes „erledigt" nie zurück', () => {
    expect(incrementPatch({ packed_count: 0, quantity: 3, packed: true })).toEqual({
      packed_count: 1,
      packed: true,
    })
  })

  it('tut bei voller Menge nichts', () => {
    expect(incrementPatch({ packed_count: 3, quantity: 3, packed: true })).toBeNull()
    expect(incrementPatch({ packed_count: 4, quantity: 3, packed: false })).toBeNull()
  })
})

describe('decrementPatch', () => {
  it('zählt eins herunter und nimmt „erledigt" zurück', () => {
    expect(decrementPatch({ packed_count: 3, quantity: 3, packed: true })).toEqual({
      packed_count: 2,
      packed: false,
    })
  })

  it('tut bei null nichts', () => {
    expect(decrementPatch({ packed_count: 0, quantity: 3, packed: true })).toBeNull()
  })
})

describe('quantityPatch', () => {
  it('rundet ab und hält mindestens 1', () => {
    expect(quantityPatch({ packed_count: 0 }, 2.7)).toEqual({ quantity: 2 })
    expect(quantityPatch({ packed_count: 0 }, 0)).toEqual({ quantity: 1 })
    expect(quantityPatch({ packed_count: 0 }, -3)).toEqual({ quantity: 1 })
    expect(quantityPatch({ packed_count: 0 }, Number.NaN)).toEqual({ quantity: 1 })
  })

  it('kappt den gepackten Stand auf die neue Menge, nur wenn er darüber liegt', () => {
    expect(quantityPatch({ packed_count: 5 }, 3)).toEqual({ quantity: 3, packed_count: 3 })
    expect(quantityPatch({ packed_count: 3 }, 3)).toEqual({ quantity: 3 })
  })
})

describe('importSources', () => {
  const lists = [
    list('L1', 'Aktuell', '2026-03-01'),
    list('L2', 'Sommer', '2026-01-01'),
    list('L3', 'Winter', '2026-02-01'),
  ]

  it('zählt je fremder Liste die Einträge der Kategorie, neueste Liste zuerst', () => {
    const items = [
      item({ list_id: 'L1', category: 'Bad' }),
      item({ list_id: 'L2', category: 'bad ' }),
      item({ list_id: 'L2', category: 'Bad' }),
      item({ list_id: 'L3', category: 'BAD' }),
      item({ list_id: 'L3', category: 'Küche' }),
      item({ list_id: 'L9', category: 'Bad' }),
    ]
    expect(importSources(items, lists, 'L1', ' Bad')).toEqual([
      { listId: 'L3', listName: 'Winter', count: 1 },
      { listId: 'L2', listName: 'Sommer', count: 2 },
    ])
  })

  it('liefert für einen leeren Namen nichts', () => {
    expect(importSources([item({ list_id: 'L2', category: '' })], lists, 'L1', '  ')).toEqual([])
  })
})

describe('importRows', () => {
  it('übernimmt Name und Menge, setzt die Kategorie und packt nichts', () => {
    const source = [item({ list_id: 'L2', name: 'Seife', quantity: 2, packed: true })]
    expect(
      importRows({
        source,
        targetItems: [],
        requestedLabel: 'Bad',
        label: 'Bad',
        listId: 'L1',
        createdBy: 'u2',
      }),
    ).toEqual([
      {
        list_id: 'L1',
        name: 'Seife',
        category: 'Bad',
        quantity: 2,
        packed_count: 0,
        packed: false,
        created_by: 'u2',
      },
    ])
  })

  it('überspringt Namen, die es in der Zielkategorie schon gibt, ohne Rücksicht auf Schreibweise', () => {
    const source = [
      item({ list_id: 'L2', name: 'Seife' }),
      item({ list_id: 'L2', name: 'Shampoo' }),
      item({ list_id: 'L2', name: 'Kamm' }),
    ]
    const targetItems = [
      item({ list_id: 'L1', name: ' seife', category: 'bad' }),
      // Gleicher Name in einer anderen Kategorie hält nicht auf.
      item({ list_id: 'L1', name: 'Shampoo', category: 'Dusche' }),
    ]
    const rows = importRows({
      source,
      targetItems,
      requestedLabel: 'Bad',
      label: 'bad',
      listId: 'L1',
      createdBy: 'u1',
    })
    expect(rows.map((r) => [r.name, r.category])).toEqual([
      ['Shampoo', 'bad'],
      ['Kamm', 'bad'],
    ])
  })
})
