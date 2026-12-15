import { computed } from 'vue'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useGuestParticipantChoice } from './guestParticipant'

const stored = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (key: string) => stored.get(key) ?? null,
  setItem: (key: string, value: string) => {
    stored.set(key, value)
  },
})

beforeEach(() => stored.clear())

describe('useGuestParticipantChoice', () => {
  it('ohne Wahl ist der Gast niemand', () => {
    expect(useGuestParticipantChoice().chosen('pot', ['p1'])).toBeNull()
  })

  it('die Wahl gilt je Ziel, solange es den Teilnehmer gibt', () => {
    const choice = useGuestParticipantChoice()
    choice.choose('pot', 'p1')
    expect(choice.chosen('pot', ['p1', 'p2'])).toBe('p1')
    expect(choice.chosen('other', ['p1'])).toBeNull()
    expect(choice.chosen('pot', ['p2'])).toBeNull()
  })

  it('eine Wahl rechnet abhängige Anzeigen neu, auch beim Wechseln', () => {
    const choice = useGuestParticipantChoice()
    const me = computed(() => choice.chosen('pot', ['p1', 'p2']))
    expect(me.value).toBeNull()
    choice.choose('pot', 'p1')
    expect(me.value).toBe('p1')
    choice.choose('pot', 'p2')
    expect(me.value).toBe('p2')
  })
})
