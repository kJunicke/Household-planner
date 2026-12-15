import { watch } from 'vue'
import type { RealtimeChannel } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import { onSessionEnd } from '@/lib/sessionEnd'

/**
 * Lebenszyklus eines Stores, der dem aktuellen Haushalt gehört (Töpfe,
 * Mitbringlisten, Richtwerte, Gastlinks).
 *
 * Der Store verwaltet sich damit selbst: sobald ein Haushalt da ist, lädt er
 * und abonniert die Änderungen; wechselt oder endet der Haushalt, räumt er ab.
 * Nachgeladen wird bei jedem (Wieder-)Beitritt des Kanals und beim
 * Zurückkehren auf den Tab — so holt ein Gerät nach, was es während eines
 * Abrisses verpasst hat.
 *
 * Zwei Schritte, weil der Store den Haushalt schon in Funktionen liest, die er
 * vor dem Kanal und dem Leeren definiert: `createHouseholdScope()` oben im
 * Setup, `follow(...)` am Ende.
 */
export function createHouseholdScope() {
  let channel: RealtimeChannel | null = null
  let visibilityHandler: (() => void) | null = null
  // Antworten eines Ladelaufs für einen inzwischen verlassenen Haushalt verwerfen.
  let activeHouseholdId: string | null = null

  const unsubscribe = () => {
    if (channel) {
      void supabase.removeChannel(channel)
      channel = null
    }
    if (visibilityHandler) {
      document.removeEventListener('visibilitychange', visibilityHandler)
      visibilityHandler = null
    }
  }

  /**
   * Dem Haushalt aus `householdId` folgen (`null`: keinem). Beobachtet sofort
   * und meldet das Abräumen fürs Session-Ende an — im Setup des Stores also
   * dort aufrufen, wo beides geschehen soll.
   */
  const follow = (
    householdId: () => string | null,
    options: {
      /** Der Kanal mit seinen Abos, noch nicht beigetreten. */
      channel: (householdId: string) => RealtimeChannel
      load: () => unknown
      /** Den Stand des Stores leeren. */
      clear: () => void
    },
  ) => {
    const reset = () => {
      unsubscribe()
      activeHouseholdId = null
      options.clear()
    }

    const subscribe = (id: string) => {
      unsubscribe()
      channel = options.channel(id).subscribe((status) => {
        if (status === 'SUBSCRIBED') void options.load()
      })

      visibilityHandler = () => {
        if (document.visibilityState === 'visible') void options.load()
      }
      document.addEventListener('visibilitychange', visibilityHandler)
    }

    watch(
      householdId,
      (id) => {
        if (id === activeHouseholdId) return
        reset()
        if (!id) return
        activeHouseholdId = id
        subscribe(id)
      },
      { immediate: true },
    )

    onSessionEnd(reset)
  }

  return {
    /** Der Haushalt, dem der Store gerade folgt; `null`, solange keiner. */
    current: (): string | null => activeHouseholdId,
    follow,
  }
}
