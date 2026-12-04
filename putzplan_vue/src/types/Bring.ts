/**
 * Mitbringliste (→ CONTEXT.md § Mitbringliste): was für einen Anlass gebraucht
 * wird und wer was mitbringt. Tabellen `bring_lists`, `bring_participants`,
 * `bring_things`, `bring_shares`, Migration 20261204120000.
 */
export interface BringList {
  list_id: string
  household_id: string
  name: string
  /** Notizen für die ganze Liste. */
  notes: string | null
  created_at: string
}

export interface BringParticipant {
  participant_id: string
  list_id: string
  household_id: string
  name: string
  /** Sein Tier, ein Emoji. */
  symbol: string
  /** Das Haushaltsmitglied hinter dem Teilnehmer; `null` bei Gästen. */
  user_id: string | null
  created_at: string
}

export interface BringThing {
  thing_id: string
  list_id: string
  household_id: string
  name: string
  /** Wie viel insgesamt gebraucht wird. */
  need: number
  /** Notiz für alle. */
  note: string
  created_at: string
  updated_at: string
}

/** Was ein Teilnehmer von einer Sache mitbringt. `count` 0: doch nichts. */
export interface BringShare {
  thing_id: string
  participant_id: string
  list_id: string
  household_id: string
  count: number
  /** Notiz zum eigenen Teil. */
  note: string
  /** Schon besorgt. Angezeigt nur der Person selbst. */
  got: boolean
  updated_at: string
}
