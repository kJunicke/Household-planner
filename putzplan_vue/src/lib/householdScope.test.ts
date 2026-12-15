import { nextTick, ref } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { removeChannel, sessionEndHandlers } = vi.hoisted(() => ({
  removeChannel: vi.fn(),
  sessionEndHandlers: [] as (() => void)[],
}))

// Der Supabase-Client bräche den Import ohne .env ab; hier zählt nur, welcher
// Kanal entfernt wird.
vi.mock('@/lib/supabase', () => ({ supabase: { removeChannel } }))

// Session-Ende ohne die gemeinsame Anmeldeliste der App: jeder Test sieht nur
// seine eigenen Abmelder.
vi.mock('@/lib/sessionEnd', () => ({
  onSessionEnd: (handler: () => void) => sessionEndHandlers.push(handler),
}))

import type { RealtimeChannel } from '@supabase/supabase-js'
import { createHouseholdScope } from './householdScope'

/** Ersatz für den Browser-Tab: Sichtbarkeit und ihre Listener. */
const fakeDocument = {
  visibilityState: 'visible' as DocumentVisibilityState,
  listeners: new Set<() => void>(),
  addEventListener(type: string, handler: () => void) {
    if (type === 'visibilitychange') this.listeners.add(handler)
  },
  removeEventListener(type: string, handler: () => void) {
    if (type === 'visibilitychange') this.listeners.delete(handler)
  },
  fire(state: DocumentVisibilityState) {
    this.visibilityState = state
    for (const handler of this.listeners) handler()
  },
}
vi.stubGlobal('document', fakeDocument)

/** Ein Kanal je Haushalt; `join(status)` spielt die Antwort von Realtime. */
const fakeChannel = (householdId: string) => {
  let onStatus: ((status: string) => void) | null = null
  const channel = {
    householdId,
    subscribe: (callback: (status: string) => void) => {
      onStatus = callback
      return channel
    },
    join: (status: string) => onStatus?.(status),
  }
  return channel
}

const setup = (initial: string | null) => {
  const householdId = ref<string | null>(initial)
  const channels: ReturnType<typeof fakeChannel>[] = []
  const load = vi.fn()
  const clear = vi.fn()
  const scope = createHouseholdScope()
  scope.follow(() => householdId.value, {
    channel: (id) => {
      const channel = fakeChannel(id)
      channels.push(channel)
      return channel as unknown as RealtimeChannel
    },
    load,
    clear,
  })
  return { householdId, channels, load, clear, scope }
}

beforeEach(() => {
  removeChannel.mockClear()
  sessionEndHandlers.length = 0
  fakeDocument.listeners.clear()
  fakeDocument.visibilityState = 'visible'
})

describe('createHouseholdScope', () => {
  it('folgt sofort dem Haushalt, der schon da ist', () => {
    const { channels, clear, scope, load } = setup('h1')
    expect(scope.current()).toBe('h1')
    expect(channels.map((c) => c.householdId)).toEqual(['h1'])
    expect(clear).toHaveBeenCalledTimes(1)
    expect(fakeDocument.listeners.size).toBe(1)
    // Geladen wird erst mit dem Beitritt.
    expect(load).not.toHaveBeenCalled()
  })

  it('ohne Haushalt abonniert und leert er nichts', () => {
    const { channels, clear, scope } = setup(null)
    expect(scope.current()).toBeNull()
    expect(channels).toEqual([])
    expect(clear).not.toHaveBeenCalled()
    expect(fakeDocument.listeners.size).toBe(0)
  })

  it('lädt bei jedem (Wieder-)Beitritt des Kanals, nicht bei anderen Meldungen', () => {
    const { channels, load } = setup('h1')
    channels[0]!.join('SUBSCRIBED')
    channels[0]!.join('CHANNEL_ERROR')
    channels[0]!.join('TIMED_OUT')
    channels[0]!.join('SUBSCRIBED')
    expect(load).toHaveBeenCalledTimes(2)
  })

  it('lädt beim Zurückkehren auf den Tab, nicht beim Verlassen', () => {
    const { load } = setup('h1')
    fakeDocument.fire('hidden')
    expect(load).not.toHaveBeenCalled()
    fakeDocument.fire('visible')
    expect(load).toHaveBeenCalledTimes(1)
  })

  it('beim Wechsel räumt er den alten Haushalt ab und folgt dem neuen', async () => {
    const { householdId, channels, clear, scope } = setup('h1')
    householdId.value = 'h2'
    await nextTick()
    expect(removeChannel).toHaveBeenCalledWith(channels[0])
    expect(clear).toHaveBeenCalledTimes(2)
    expect(channels.map((c) => c.householdId)).toEqual(['h1', 'h2'])
    expect(scope.current()).toBe('h2')
    expect(fakeDocument.listeners.size).toBe(1)
  })

  it('endet der Haushalt, räumt er ab und abonniert nichts Neues', async () => {
    const { householdId, channels, clear, scope, load } = setup('h1')
    householdId.value = null
    await nextTick()
    expect(removeChannel).toHaveBeenCalledWith(channels[0])
    expect(clear).toHaveBeenCalledTimes(2)
    expect(channels).toHaveLength(1)
    expect(scope.current()).toBeNull()
    fakeDocument.fire('visible')
    expect(load).not.toHaveBeenCalled()
  })

  it('räumt beim Session-Ende ab', () => {
    const { channels, clear, scope } = setup('h1')
    for (const handler of sessionEndHandlers) handler()
    expect(removeChannel).toHaveBeenCalledWith(channels[0])
    expect(clear).toHaveBeenCalledTimes(2)
    expect(scope.current()).toBeNull()
    expect(fakeDocument.listeners.size).toBe(0)
  })
})
