/**
 * **Daily Quests** — persönliche Tagesaufgaben ganz oben auf der Pinnwand.
 * Jede gilt für **jedes** Mitglied einzeln und für einen Tag: erledigt sie einer,
 * bleibt sie für die anderen offen; am nächsten Tag ist sie für alle wieder da.
 *
 * Erledigt wird eine Quest als **Quick-Aufgabe** mit dem Buchungstitel
 * (`questBookingTitle`) und ihren Punkten — so zählt sie wie jede Erledigung
 * ins Wochenziel, in die Bilanz und in den Verlauf, ohne eigene Tabelle. Ob sie
 * heute erledigt ist, liest die Wand aus den Erledigungen der Woche
 * (`householdStore.weeklyCompletions`); heute liegt immer in der Woche. Wer den
 * Eintrag im Verlauf löscht oder den Fetzen zurückklebt, hat die Quest wieder
 * offen.
 */
export interface DailyQuest {
  id: string
  title: string
  /** Was die Quest bucht: der übliche Wert der Arbeit plus `bonus`. */
  points: number
  /** Der Teil von `points`, den es nur als Quest gibt, einmal am Tag. */
  bonus: number
}

export const DAILY_QUESTS: readonly DailyQuest[] = [
  // 10 Minuten aufräumen sind sonst 2 Punkte; als Quest 3 (Kilian, 29.11.2026).
  { id: 'aufraeumen-10', title: '10 Minuten aufräumen', points: 3, bonus: 1 },
]

/**
 * Das Monster des Tages: jeden Tag ein anderes, für alle im Haushalt dasselbe.
 * Die Zeichnung steht in `DailyQuestBoard.vue`, unter derselben `id`.
 */
export interface QuestMonster {
  id: string
  name: string
  /** Die kleine Geschichte auf dem Aushang; kurz, sie hat zwei Zeilen. */
  story: string
}

export const QUEST_MONSTERS: readonly QuestMonster[] = [
  {
    id: 'kruemel',
    name: 'Krümelmonster',
    story: 'Das Krümelmonster hat sich im Wohnzimmer verschanzt. Schlag es zurück!',
  },
  {
    id: 'flusenwolf',
    name: 'Flusenwolf',
    story: 'Unterm Sofa heult der Flusenwolf. Zeig ihm, wer hier wohnt!',
  },
  {
    id: 'sockenkrake',
    name: 'Sockenkrake',
    story: 'Die Sockenkrake hat das Schlafzimmer umschlungen. Befrei es!',
  },
  {
    id: 'tassengeist',
    name: 'Tassengespenst',
    story: 'Auf dem Couchtisch spukt das Tassengespenst. Bring es zur Ruhe!',
  },
  {
    id: 'kabelschlange',
    name: 'Kabelschlange',
    story: 'Die Kabelschlange windet sich durch den Flur. Bändige sie!',
  },
  {
    id: 'krempeldrache',
    name: 'Krempeldrache',
    story: 'Der Krempeldrache hortet Zeug auf dem Esstisch. Hol es dir zurück!',
  },
  {
    id: 'papierschleim',
    name: 'Papierschleim',
    story: 'Der Papierschleim kriecht über den Schreibtisch. Räum ihn weg!',
  },
]

const DAY_MS = 86_400_000

/** Laufende Nummer des Kalendertags von `date` in Ortszeit. */
const dayNumber = (date: Date) =>
  Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS)

/** Kleiner Zufallsgenerator mit Startwert (mulberry32): gleiche Woche, gleiche Folge. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
}

const shuffledOrder = (block: number): number[] => {
  const random = seeded(block)
  const order = QUEST_MONSTERS.map((_, i) => i)
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }
  return order
}

/**
 * Die Folge der Monster für einen Block aus sieben Tagen: jedes genau einmal,
 * zufällig gemischt. Am Übergang darf nicht dasselbe Monster zweimal kommen;
 * dann tauschen die ersten beiden. Der Tausch rührt den letzten Platz nicht an,
 * deshalb genügt der Vergleich mit der ungetauschten Folge davor.
 */
const blockOrder = (block: number): number[] => {
  const order = shuffledOrder(block)
  const before = shuffledOrder(block - 1)
  if (order[0] === before[before.length - 1]) [order[0], order[1]] = [order[1]!, order[0]!]
  return order
}

/** Welches Monster am Kalendertag von `now` (Ortszeit) auf dem Aushang steht. */
export function monsterOfDay(now: Date): QuestMonster {
  const day = dayNumber(now)
  const size = QUEST_MONSTERS.length
  const block = Math.floor(day / size)
  return QUEST_MONSTERS[blockOrder(block)[day - block * size]!]!
}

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
