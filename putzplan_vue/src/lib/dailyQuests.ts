/**
 * **Daily Quests** — persönliche Tagesaufgaben ganz oben auf der Pinnwand.
 * Jede gilt für **jedes** Mitglied einzeln und für einen Tag: erledigt sie einer,
 * bleibt sie für die anderen offen; am nächsten Tag ist sie für alle wieder da.
 *
 * Erledigt wird eine Quest als **Quick-Aufgabe** mit dem Buchungstitel
 * (`questBookingTitle`) und ihren Bonuspunkten — so zählt sie wie jede
 * Erledigung ins Wochenziel, in die Bilanz und in den Verlauf, ohne eigene
 * Tabelle. Ob sie heute erledigt ist, liest die Wand aus den Erledigungen der
 * Woche (`householdStore.weeklyCompletions`); heute liegt immer in der Woche.
 * Wer den Eintrag im Verlauf löscht, hat die Quest wieder offen.
 */
export interface DailyQuest {
  id: string
  title: string
  /** Die kleine Geschichte auf dem Aushang. */
  story: string
  points: number
}

export const DAILY_QUESTS: readonly DailyQuest[] = [
  {
    id: 'aufraeumen-10',
    title: '10 Minuten aufräumen',
    story: 'Das Krümelmonster hat sich im Wohnzimmer verschanzt. Zieh los und schlag es zurück!',
    points: 1,
  },
]

const BOOKING_PREFIX = 'Daily Quest: '

/** Titel der Quick-Aufgabe, als die eine Quest gebucht wird — und an dem sie wiedererkannt wird. */
export const questBookingTitle = (quest: DailyQuest) => `${BOOKING_PREFIX}${quest.title}`

interface BookedCompletion {
  user_id: string
  completed_at: string
  tasks: { title?: string } | null
}

const sameLocalDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate()

/** Hat `userId` die Quest am Kalendertag von `now` (Ortszeit) schon erledigt? */
export function questDoneToday(
  completions: readonly BookedCompletion[],
  quest: DailyQuest,
  userId: string,
  now: Date,
): boolean {
  const title = questBookingTitle(quest)
  return completions.some(
    (c) =>
      c.user_id === userId &&
      c.tasks?.title === title &&
      sameLocalDay(new Date(c.completed_at), now),
  )
}
