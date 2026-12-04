/**
 * Wer ein **Gast** in einem Topf oder auf einer Mitbringliste ist (CONTEXT.md § Gast; ADR-0006): die
 * gewählte Teilnehmer-Kennung, je Ziel im Browser gemerkt. Niemand prüft sie —
 * Vertrauensbasis. Ist sie vergessen oder gibt es den Teilnehmer nicht mehr,
 * wählt der Gast neu.
 *
 * Ein Speicher, der wirft (privater Modus, voll), gilt als leer: dann wählt
 * der Gast eben bei jedem Öffnen.
 */
type GuestStorage = Pick<Storage, 'getItem' | 'setItem'>

const key = (targetId: string) => `putzplan.guest.participant.${targetId}`

/** Gemerkte Kennung, wenn sie noch zu einem Teilnehmer gehört. */
export function rememberedGuestParticipant(
  storage: GuestStorage,
  targetId: string,
  participantIds: readonly string[],
): string | null {
  let id: string | null
  try {
    id = storage.getItem(key(targetId))
  } catch {
    return null
  }
  return id !== null && participantIds.includes(id) ? id : null
}

export function rememberGuestParticipant(
  storage: GuestStorage,
  targetId: string,
  participantId: string,
): void {
  try {
    storage.setItem(key(targetId), participantId)
  } catch {
    // Nicht gemerkt — beim nächsten Öffnen wählt der Gast neu.
  }
}
