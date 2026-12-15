import { ref } from 'vue'
import { rememberGuestParticipant, rememberedGuestParticipant } from './guestIdentity'

/**
 * Wen ein **Gast** in einem Topf oder auf einer Mitbringliste gewählt hat
 * („Das bin ich“), reaktiv. Gemerkt wird je Ziel im Browser (`@/lib/guestIdentity`);
 * eine neue Wahl ersetzt die alte (Wechseln).
 */
export function useGuestParticipantChoice() {
  // Der Browser-Speicher ist nicht reaktiv: jede Wahl zählt diesen Zähler
  // hoch, damit Anzeigen, die vom eigenen Teilnehmer abhängen, neu rechnen.
  const version = ref(0)

  return {
    /** Die gewählte Kennung, wenn sie noch zu einem von `participantIds` gehört. */
    chosen: (targetId: string, participantIds: readonly string[]): string | null => {
      void version.value
      return rememberedGuestParticipant(localStorage, targetId, participantIds)
    },
    choose: (targetId: string, participantId: string): void => {
      rememberGuestParticipant(localStorage, targetId, participantId)
      version.value++
    },
  }
}
