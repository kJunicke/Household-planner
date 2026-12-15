import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'

import type { PendingMutation } from '@/types/PendingMutation'

// Die Warteschlange meldet sich beim Sync-Indikator an und zeigt Toasts; beides
// hängt an Pinia bzw. am Header. Hier zählt nur, was sie ihnen übergibt.
const { showToast, registerSyncSource } = vi.hoisted(() => ({
  showToast: vi.fn(),
  registerSyncSource: vi.fn(),
}))
vi.mock('@/stores/toastStore', () => ({ useToastStore: () => ({ showToast }) }))
vi.mock('@/composables/useSyncStatus', () => ({ registerSyncSource }))

import { createMutationQueue, type MutationQueueOptions } from './mutationQueue'

const memoryStorage = () => {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
    key: (i: number) => [...data.keys()][i] ?? null,
    get length() {
      return data.size
    },
  }
}

let storage: ReturnType<typeof memoryStorage>
let nav: { onLine: boolean }

beforeEach(() => {
  storage = memoryStorage()
  nav = { onLine: true }
  vi.stubGlobal('localStorage', storage)
  vi.stubGlobal('navigator', nav)
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  showToast.mockReset()
  registerSyncSource.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const KEY = 'test_mutation_queue'
const OWNER = 'user-1:hh-1'

let n = 0
const stored = (overrides: Partial<PendingMutation> = {}): PendingMutation => ({
  queueId: `s${n++}`,
  operation: 'update',
  payload: { itemId: 'item-1', updates: { purchased: true } },
  timestamp: 1,
  retries: 0,
  ...overrides,
})

const storedQueue = (owner: string) => {
  const raw = storage.getItem(`${KEY}:${owner}`)
  return raw === null ? null : (JSON.parse(raw) as PendingMutation[])
}

const setup = (opts: Partial<MutationQueueOptions> = {}) => {
  const owner = ref<string | null>(OWNER)
  const process = vi.fn<(m: PendingMutation) => Promise<boolean>>(async () => true)
  const queue = createMutationQueue({
    storageKey: KEY,
    owner: () => owner.value,
    syncSourceKey: 'test',
    process,
    successToast: 'Liste synchronisiert',
    ...opts,
  })
  return { owner, process, queue }
}

const serverRejects = { message: 'new row violates check constraint', code: '23514' }
const fetchFailed = { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' }

describe('createMutationQueue — Speicher und Besitzer', () => {
  it('stellt die Warteschlange des Besitzers beim Anlegen sofort her', () => {
    const waiting = [stored(), stored()]
    storage.setItem(`${KEY}:${OWNER}`, JSON.stringify(waiting))

    const { queue } = setup()

    expect(queue.queue.value).toEqual(waiting)
    expect(queue.hasPending.value).toBe(true)
    expect(registerSyncSource).toHaveBeenCalledWith('test', {
      hasPending: queue.hasPending,
      isSyncing: queue.isSyncing,
    })
  })

  it('lädt ohne Besitzer nichts', () => {
    storage.setItem(`${KEY}:${OWNER}`, JSON.stringify([stored()]))
    const { queue } = setup({ owner: () => null })
    expect(queue.queue.value).toEqual([])
  })

  it('spiegelt jede Änderung unter dem Besitzer und räumt den Schlüssel, wenn sie leer ist', async () => {
    const { queue } = setup()

    queue.add({ operation: 'delete', payload: { itemId: 'item-9' } })
    await nextTick()
    expect(storedQueue(OWNER)).toHaveLength(1)

    queue.queue.value = []
    await nextTick()
    expect(storedQueue(OWNER)).toBeNull()
  })

  it('sichert beim Besitzerwechsel die alte Warteschlange und lädt die neue', async () => {
    const other = [stored({ queueId: 'other' })]
    storage.setItem(`${KEY}:user-2:hh-1`, JSON.stringify(other))
    const { owner, queue } = setup()
    queue.add({ operation: 'delete', payload: { itemId: 'item-9' } })
    await nextTick()

    owner.value = 'user-2:hh-1'
    await nextTick()

    expect(storedQueue(OWNER)?.map((m) => m.payload.itemId)).toEqual(['item-9'])
    expect(queue.queue.value).toEqual(other)
  })

  it('übernimmt einen Altbestand nur, wenn ownsLegacy ihn dem Haushalt zuordnet', () => {
    const legacy = [stored({ payload: { listId: 'list-1', name: 'Milch' }, operation: 'create' })]
    storage.setItem(KEY, JSON.stringify(legacy))
    let known = new Set<string>()
    const { queue } = setup({ ownsLegacy: (l) => l.every((m) => known.has(m.payload.listId!)) })
    expect(queue.queue.value).toEqual([])

    known = new Set(['list-1'])
    queue.adoptLegacy()

    expect(queue.queue.value).toEqual(legacy)
    expect(storage.getItem(KEY)).toBeNull()
  })

  it('adoptLegacy lässt eine schon gefüllte Warteschlange stehen', () => {
    storage.setItem(KEY, JSON.stringify([stored({ queueId: 'legacy' })]))
    const { queue } = setup({ ownsLegacy: () => true })
    // Beim Anlegen schon übernommen; ein zweiter Altbestand bleibt liegen.
    storage.setItem(KEY, JSON.stringify([stored({ queueId: 'legacy-2' })]))
    queue.adoptLegacy()
    expect(queue.queue.value.map((m) => m.queueId)).toEqual(['legacy'])
    expect(storage.getItem(KEY)).not.toBeNull()
  })

  it('speichert für einen Gast nie etwas und räumt einen Rest weg', async () => {
    const guest = 'guest:user-3:hh-1'
    storage.setItem(`${KEY}:${guest}`, JSON.stringify([stored()]))
    const { queue } = setup({ owner: () => guest })
    expect(queue.queue.value).toEqual([])
    expect(storage.getItem(`${KEY}:${guest}`)).toBeNull()

    nav.onLine = false
    queue.add({ operation: 'delete', payload: { itemId: 'x' } })
    await nextTick()
    expect(storage.getItem(`${KEY}:${guest}`)).toBeNull()
  })
})

describe('createMutationQueue — add, rewrite, pendingItemIds', () => {
  it('vergibt queueId, Zeitstempel und null Fehlversuche', () => {
    const { queue } = setup()
    const m = queue.add({ operation: 'update', payload: { itemId: 'a', updates: {} } })
    expect(m.queueId).toMatch(/^\d+_[a-z0-9]{1,9}$/)
    expect(m.retries).toBe(0)
    expect(typeof m.timestamp).toBe('number')
    expect(queue.queue.value).toEqual([m])
  })

  it('stößt für einen angemeldeten Nutzer keinen Sync an', () => {
    const { queue, process } = setup()
    queue.add({ operation: 'update', payload: { itemId: 'a', updates: {} } })
    expect(process).not.toHaveBeenCalled()
  })

  it('schreibt für einen Gast sofort, auch ohne Netz', async () => {
    nav.onLine = false
    const { queue, process } = setup({ owner: () => 'guest:user-3:hh-1' })
    queue.add({ operation: 'update', payload: { itemId: 'a', updates: {} } })
    await vi.waitFor(() => expect(queue.queue.value).toEqual([]))
    expect(process).toHaveBeenCalledOnce()
  })

  it('rewrite und pendingItemIds sehen alle wartenden Mutationen', () => {
    const { queue } = setup()
    queue.add({ operation: 'update', payload: { itemId: 'temp_1', updates: {} } })
    queue.add({ operation: 'delete', payload: { entity: 'category', categoryId: 'temp_c' } })
    queue.add({ operation: 'delete', payload: { itemId: 'real-2' } })

    queue.rewrite((m) => {
      if (m.payload.itemId === 'temp_1') m.payload.itemId = 'real-1'
    })

    expect(queue.pendingItemIds()).toEqual(new Set(['real-1', 'real-2']))
  })
})

describe('createMutationQueue — sync', () => {
  it('kehrt ohne Netz sofort zurück, ohne etwas zu versuchen', async () => {
    const { queue, process } = setup()
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    nav.onLine = false
    await queue.sync()
    expect(process).not.toHaveBeenCalled()
    expect(queue.queue.value).toHaveLength(1)
  })

  it('arbeitet der Reihe nach ab, meldet Erfolg und gleicht danach ab', async () => {
    const order: string[] = []
    let syncingDuringProcess = false
    let reconcilingDuringReconcile = false
    const reconcile = vi.fn(async () => {
      reconcilingDuringReconcile = queue.isReconciling()
    })
    const { queue } = setup({
      reconcile,
      process: async (m) => {
        syncingDuringProcess = queue.isSyncing.value
        order.push(m.payload.itemId!)
        return true
      },
    })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    queue.add({ operation: 'delete', payload: { itemId: 'b' } })

    await queue.sync()

    expect(order).toEqual(['a', 'b'])
    expect(queue.queue.value).toEqual([])
    expect(syncingDuringProcess).toBe(true)
    expect(queue.isSyncing.value).toBe(false)
    expect(showToast).toHaveBeenCalledWith('Liste synchronisiert', 'success', 2000)
    expect(reconcile).toHaveBeenCalledOnce()
    expect(reconcilingDuringReconcile).toBe(true)
    expect(queue.isReconciling()).toBe(false)
  })

  it('ohne successToast bleibt der Erfolg still', async () => {
    const { queue } = setup({ successToast: undefined })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    await queue.sync()
    expect(showToast).not.toHaveBeenCalled()
  })

  it('lässt eine Mutation mit process → false liegen, ohne Meldung und ohne Abgleich', async () => {
    const reconcile = vi.fn()
    const { queue } = setup({ reconcile, process: async () => false })
    queue.add({ operation: 'delete', payload: { entity: 'category', categoryId: 'temp_c' } })
    await queue.sync()
    expect(queue.queue.value).toHaveLength(1)
    expect(queue.queue.value[0].retries).toBe(0)
    expect(showToast).not.toHaveBeenCalled()
    expect(reconcile).not.toHaveBeenCalled()
  })

  it('zählt einen abgelehnten Versuch und meldet ihn, ohne abzugleichen', async () => {
    const reconcile = vi.fn()
    const { queue } = setup({
      reconcile,
      process: async () => {
        throw serverRejects
      },
    })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    await queue.sync()
    expect(queue.queue.value[0].retries).toBe(1)
    expect(queue.queue.value[0].lastError).toBe('new row violates check constraint')
    expect(showToast).toHaveBeenCalledWith(
      '1 Änderung(en) konnten nicht synchronisiert werden',
      'error',
      3000,
    )
    expect(reconcile).not.toHaveBeenCalled()
  })

  it('bricht bei einem Netzfehler still ab; der Rest wartet', async () => {
    const reconcile = vi.fn()
    const process = vi.fn(async () => {
      throw fetchFailed
    })
    const { queue } = setup({ reconcile, process })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    queue.add({ operation: 'delete', payload: { itemId: 'b' } })
    await queue.sync()
    expect(process).toHaveBeenCalledOnce()
    expect(queue.queue.value).toHaveLength(2)
    expect(queue.queue.value[0].retries).toBe(0)
    expect(showToast).not.toHaveBeenCalled()
    expect(reconcile).not.toHaveBeenCalled()
  })

  it('verwirft nach maxRetries samt Folgemutationen, meldet es und gleicht trotz Rest ab', async () => {
    const onDiscarded = vi.fn()
    const reconcile = vi.fn()
    const { queue } = setup({
      onDiscarded,
      reconcile,
      maxRetries: 1,
      process: async (m) => {
        if (m.operation === 'create') throw serverRejects
        return false
      },
    })
    queue.add({ operation: 'create', payload: { name: 'Milch', tempId: 'temp_1' } })
    queue.add({ operation: 'update', payload: { itemId: 'temp_1', updates: {} } })
    queue.add({ operation: 'delete', payload: { entity: 'category', categoryId: 'temp_c' } })

    await queue.sync()

    expect(onDiscarded).toHaveBeenCalledOnce()
    expect(onDiscarded.mock.calls[0][0].map((m: PendingMutation) => m.operation)).toEqual([
      'create',
      'update',
    ])
    expect(queue.queue.value.map((m) => m.payload.categoryId)).toEqual(['temp_c'])
    expect(showToast).toHaveBeenCalledWith(
      '2 Änderung(en) ließen sich nicht speichern und wurden verworfen',
      'error',
      5000,
    )
    expect(reconcile).toHaveBeenCalledOnce()
  })

  it('verwirft für einen Gast jeden Fehlschlag sofort, auch einen Netzfehler', async () => {
    const onDiscarded = vi.fn()
    const { queue } = setup({
      owner: () => 'guest:user-3:hh-1',
      onDiscarded,
      process: async () => {
        throw fetchFailed
      },
    })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    await vi.waitFor(() => expect(onDiscarded).toHaveBeenCalledOnce())
    expect(queue.queue.value).toEqual([])
  })

  it('läuft nicht doppelt: ein zweiter Aufruf während eines Durchlaufs kehrt sofort zurück', async () => {
    let release!: () => void
    const process = vi.fn(
      () =>
        new Promise<boolean>((resolve) => {
          release = () => resolve(true)
        }),
    )
    const { queue } = setup({ process })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    const first = queue.sync()
    await queue.sync()
    expect(process).toHaveBeenCalledOnce()
    release()
    await first
    expect(queue.queue.value).toEqual([])
  })

  it('streicht nach einem Besitzerwechsel mitten im Lauf in der gesicherten Warteschlange', async () => {
    let release!: () => void
    const reconcile = vi.fn()
    const { owner, queue } = setup({
      reconcile,
      process: () =>
        new Promise<boolean>((resolve) => {
          release = () => resolve(true)
        }),
    })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    queue.add({ operation: 'delete', payload: { itemId: 'b' } })
    const running = queue.sync()
    await vi.waitFor(() => expect(release).toBeDefined())

    owner.value = null
    await nextTick()
    expect(storedQueue(OWNER)).toHaveLength(2)

    release()
    await running

    expect(storedQueue(OWNER)?.map((m) => m.payload.itemId)).toEqual(['b'])
    expect(showToast).not.toHaveBeenCalled()
    expect(reconcile).not.toHaveBeenCalled()
  })

  it('sagt einmal Bescheid, wenn der Server schon länger scheitert', async () => {
    const { queue } = setup({
      process: async () => {
        throw Object.assign({ message: 'boom', code: '' }, { status: 500 })
      },
    })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    queue.queue.value[0].serverRetries = 1
    queue.queue.value[0].lastServerFailedAt = 0
    await queue.sync()
    expect(showToast).toHaveBeenCalledWith(
      'Server antwortet nicht – Änderungen warten',
      'info',
      4000,
    )
  })
})

describe('createMutationQueue — Einkauf (reload, attemptWhileOffline)', () => {
  it('reload liest die gespeicherte Warteschlange neu und ersetzt die im Speicher', () => {
    const { queue } = setup()
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    const elsewhere = [stored({ queueId: 'from-storage' })]
    storage.setItem(`${KEY}:${OWNER}`, JSON.stringify(elsewhere))

    queue.reload()

    expect(queue.queue.value).toEqual(elsewhere)
  })

  it('reload übernimmt einen Altbestand, sobald ownsLegacy ihn zuordnet', () => {
    const legacy = [stored({ queueId: 'legacy', payload: { listId: 'list-1' } })]
    storage.setItem(KEY, JSON.stringify(legacy))
    let known = false
    const { queue } = setup({ ownsLegacy: () => known })
    expect(queue.queue.value).toEqual([])

    known = true
    queue.reload()

    expect(queue.queue.value).toEqual(legacy)
    expect(storage.getItem(KEY)).toBeNull()
  })

  it('reload leert für einen Gast, was nur im Speicher wartet', async () => {
    let release!: () => void
    const { queue } = setup({
      owner: () => 'guest:user-3:hh-1',
      process: () =>
        new Promise<boolean>((resolve) => {
          release = () => resolve(true)
        }),
    })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    queue.add({ operation: 'delete', payload: { itemId: 'b' } })

    queue.reload()

    expect(queue.queue.value).toEqual([])
    release()
    await vi.waitFor(() => expect(queue.isSyncing.value).toBe(false))
  })

  it('reload ohne Besitzer leert die Warteschlange', () => {
    const owner = ref<string | null>(OWNER)
    storage.setItem(`${KEY}:${OWNER}`, JSON.stringify([stored()]))
    const queue = createMutationQueue({
      storageKey: KEY,
      owner: () => owner.value,
      syncSourceKey: 'test',
      process: async () => true,
    })
    owner.value = null
    queue.reload()
    expect(queue.queue.value).toEqual([])
  })

  it('attemptWhileOffline versucht trotz navigator.onLine false; der Netzfehler hält still an', async () => {
    const reconcile = vi.fn()
    const process = vi.fn(async () => {
      throw fetchFailed
    })
    const { queue } = setup({ attemptWhileOffline: true, reconcile, process })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    nav.onLine = false

    await queue.sync()

    expect(process).toHaveBeenCalledOnce()
    expect(queue.queue.value).toHaveLength(1)
    expect(queue.queue.value[0].retries).toBe(0)
    expect(showToast).not.toHaveBeenCalled()
    expect(reconcile).not.toHaveBeenCalled()
  })

  it('attemptWhileOffline: gelingt der Versuch trotzdem, läuft alles wie online', async () => {
    const reconcile = vi.fn()
    const { queue, process } = setup({ attemptWhileOffline: true, reconcile })
    queue.add({ operation: 'delete', payload: { itemId: 'a' } })
    nav.onLine = false

    await queue.sync()

    expect(process).toHaveBeenCalledOnce()
    expect(queue.queue.value).toEqual([])
    expect(showToast).toHaveBeenCalledWith('Liste synchronisiert', 'success', 2000)
    expect(reconcile).toHaveBeenCalledOnce()
  })
})
