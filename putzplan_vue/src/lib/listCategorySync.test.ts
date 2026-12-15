import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'

import type { CategoryRow } from '@/types/CategoryRow'
import type { PendingMutation } from '@/types/PendingMutation'

// Ersatz für den Supabase-Client: jede Kette `from(...)…` wird mitgeschrieben
// und beim `await` mit der nächsten vorbereiteten Antwort beantwortet.
const { calls, responses } = vi.hoisted(() => ({
  calls: [] as string[][],
  responses: [] as unknown[],
}))
vi.mock('./supabase', () => {
  const chainFor = (table: string) => {
    const chain = [`from ${table}`]
    const proxy: object = new Proxy(
      {},
      {
        get(_target, prop) {
          if (prop === 'then') {
            calls.push(chain)
            const response = responses.shift()
            return (resolve: (v: unknown) => void) => resolve(response)
          }
          return (...args: unknown[]) => {
            chain.push(`${String(prop)} ${JSON.stringify(args)}`)
            return proxy
          }
        },
      },
    )
    return proxy
  }
  return { supabase: { from: chainFor } }
})

import { createListCategorySync } from './listCategorySync'

const row = (category_id: string, name: string, sort_order = 0): CategoryRow => ({
  category_id,
  household_id: 'hh',
  list_id: 'L1',
  name,
  sort_order,
  created_at: '2026-01-01',
})

const mutation = (
  operation: PendingMutation['operation'],
  payload: PendingMutation['payload'],
): PendingMutation => ({
  queueId: 'q',
  operation,
  payload: { entity: 'category', ...payload },
  timestamp: 0,
  retries: 0,
})

const setup = (rows: CategoryRow[], waiting: PendingMutation[] = []) => {
  const categories = ref<CategoryRow[]>(rows)
  const sync = createListCategorySync({
    table: 'packing_categories',
    categories,
    queue: { rewrite: (fn) => waiting.forEach(fn) },
    householdId: () => 'hh',
  })
  return { categories, sync, waiting }
}

beforeEach(() => {
  calls.length = 0
  responses.length = 0
})

describe('processCategoryMutation — create', () => {
  it('legt an, tauscht die temp-Zeile und biegt wartende Mutationen um', async () => {
    const pendingRename = mutation('update', { categoryId: 'temp_1', updates: { name: 'X' } })
    const { categories, sync } = setup([row('temp_1', 'Badezimmer')], [pendingRename])
    responses.push({ data: row('c1', 'Bad'), error: null, status: 201 })

    const done = await sync.processCategoryMutation(
      mutation('create', { listId: 'L1', name: 'Bad', sortOrder: 3, tempCategoryId: 'temp_1' }),
    )

    expect(done).toBe(true)
    expect(calls[0]).toEqual([
      'from packing_categories',
      `insert ${JSON.stringify([{ household_id: 'hh', list_id: 'L1', name: 'Bad', sort_order: 3 }])}`,
      'select []',
      'single []',
    ])
    expect(categories.value.map((c) => [c.category_id, c.name])).toEqual([['c1', 'Badezimmer']])
    expect(pendingRename.payload.categoryId).toBe('c1')
  })

  it('verschmilzt bei 23505 mit der bestehenden Zeile gleichen Namens', async () => {
    const { categories, sync } = setup([row('temp_1', 'bad')])
    responses.push({ data: null, error: { code: '23505', message: 'dup' }, status: 409 })
    responses.push({ data: row('c9', 'Bad'), error: null })

    const done = await sync.processCategoryMutation(
      mutation('create', { listId: 'L1', name: 'bad', tempCategoryId: 'temp_1' }),
    )

    expect(done).toBe(true)
    expect(calls[1]).toEqual([
      'from packing_categories',
      'select ["*"]',
      'eq ["list_id","L1"]',
      'ilike ["name","bad"]',
      'single []',
    ])
    expect(categories.value.map((c) => [c.category_id, c.name])).toEqual([['c9', 'bad']])
  })

  it('wirft jeden anderen Fehler mit dem HTTP-Status', async () => {
    const { sync } = setup([row('temp_1', 'Bad')])
    responses.push({ data: null, error: { code: '42501', message: 'rls' }, status: 403 })
    await expect(
      sync.processCategoryMutation(
        mutation('create', { listId: 'L1', name: 'Bad', tempCategoryId: 'temp_1' }),
      ),
    ).rejects.toMatchObject({ code: '42501', status: 403 })
  })
})

describe('processCategoryMutation — update und delete', () => {
  it('benennt um', async () => {
    const { categories, sync } = setup([row('c1', 'Neu')])
    responses.push({ error: null, status: 204 })
    const done = await sync.processCategoryMutation(
      mutation('update', { categoryId: 'c1', updates: { name: 'Neu' } }),
    )
    expect(done).toBe(true)
    expect(calls).toHaveLength(1)
    expect(categories.value).toHaveLength(1)
  })

  it('löscht bei 23505 die umbenannte Zeile: sie verschmilzt mit der gleichnamigen', async () => {
    const { categories, sync } = setup([row('c1', 'Bad'), row('c2', 'Bad')])
    responses.push({ error: { code: '23505', message: 'dup' }, status: 409 })
    responses.push({ error: null, status: 204 })

    const done = await sync.processCategoryMutation(
      mutation('update', { categoryId: 'c1', updates: { name: 'Bad' } }),
    )

    expect(done).toBe(true)
    expect(calls[1]).toEqual(['from packing_categories', 'delete []', 'eq ["category_id","c1"]'])
    expect(categories.value.map((c) => c.category_id)).toEqual(['c2'])
  })

  it('löscht und wirft einen Fehler beim Löschen weiter', async () => {
    const { sync } = setup([])
    responses.push({ error: null, status: 204 })
    await expect(
      sync.processCategoryMutation(mutation('delete', { categoryId: 'c1' })),
    ).resolves.toBe(true)
    responses.push({ error: { code: '42501', message: 'rls' }, status: 403 })
    await expect(
      sync.processCategoryMutation(mutation('delete', { categoryId: 'c1' })),
    ).rejects.toMatchObject({ status: 403 })
  })
})

describe('Realtime', () => {
  it('fügt neue Zeilen einmal ein, ersetzt geänderte und entfernt gelöschte', () => {
    const { categories, sync } = setup([row('c1', 'Bad')])
    const event = (eventType: string, data: Partial<CategoryRow>) =>
      ({ eventType, new: data, old: data }) as never

    sync.applyRealtimeChange(event('INSERT', row('c1', 'Bad')))
    sync.applyRealtimeChange(event('INSERT', row('c2', 'Küche')))
    sync.applyRealtimeChange(event('UPDATE', row('c1', 'Badezimmer')))
    sync.applyRealtimeChange(event('UPDATE', row('c7', 'Unbekannt')))
    expect(categories.value.map((c) => [c.category_id, c.name])).toEqual([
      ['c1', 'Badezimmer'],
      ['c2', 'Küche'],
    ])

    sync.applyRealtimeDelete(event('DELETE', { category_id: 'c1' }))
    expect(categories.value.map((c) => c.category_id)).toEqual(['c2'])
  })
})
