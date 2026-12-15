/**
 * Die Zeichnungen der Monster des Tages auf dem Aushang der Daily Quests
 * (→ `DailyQuestBoard.vue`), unter derselben `id` wie in `QUEST_MONSTERS`
 * (`lib/dailyQuests.ts`). Reine Daten.
 */

/**
 * Die Monster, gezeichnet rechts in der Szene (viewBox 120 × 64, Boden bei
 * y = 58). `body` sind gefüllte Formen in `fill`, `cords` dicke Striche in
 * derselben Farbe (Schlange, Tentakel), `details` dünne Tintenstriche. Die
 * Augen liegen auf `eyes`: wach als Punkte mit bösen Brauen, erschlagen als
 * Kreuzchen; die Zunge hängt an `mouth`. `dark`: ein helles Monster, dessen
 * Augen dunkel statt hell sind.
 */
interface MonsterArt {
  fill: string
  body: string[]
  cords?: string[]
  details?: string[]
  eyes: [number, number][]
  mouth: [number, number]
  dark?: boolean
}

export const MONSTER_ART: Record<string, MonsterArt> = {
  kruemel: {
    fill: '#8c7a66',
    body: [
      'M86 56 q-6 -2 -6 -10 q-4 -6 2 -12 q0 -8 9 -9 q6 -6 13 -1 q8 -1 10 7 q7 4 4 12 q3 8 -5 12 q-4 3 -10 1 q-5 3 -10 0 q-4 2 -7 0 z',
    ],
    eyes: [
      [94, 42],
      [104, 42],
    ],
    mouth: [99, 49],
  },
  flusenwolf: {
    fill: '#a9a29a',
    body: [
      'M84 57 q-3 -14 3 -22 l-2 -11 l9 7 q5 -3 10 0 l9 -7 l-2 11 q6 8 3 22 q-4 -3 -7 0 q-3 -3 -8 0 q-4 -3 -8 0 q-4 -3 -7 0 z',
    ],
    eyes: [
      [94, 40],
      [104, 40],
    ],
    mouth: [99, 48],
  },
  sockenkrake: {
    fill: '#c77fb0',
    body: ['M85 50 q-1 -22 14 -22 q15 0 14 22 z'],
    cords: ['M88 50 q-2 6 -7 7', 'M95 50 q-1 6 -4 8', 'M103 50 q1 6 4 8', 'M110 50 q2 6 7 7'],
    eyes: [
      [94, 40],
      [104, 40],
    ],
    mouth: [99, 46],
  },
  tassengeist: {
    fill: '#f4f1ea',
    dark: true,
    body: [
      'M86 58 v-20 a13 13 0 0 1 26 0 v20 l-4.3 -4 l-4.3 4 l-4.4 -4 l-4.3 4 l-4.4 -4 z',
      'M94 25 v-7 h10 v7 z',
    ],
    details: ['M104 19 q4 0 4 3 q0 3 -4 3'],
    eyes: [
      [94, 39],
      [104, 39],
    ],
    mouth: [99, 46],
  },
  kabelschlange: {
    fill: '#6f9a5b',
    body: ['M86 30 a8 7.5 0 1 1 16 0 a8 7.5 0 1 1 -16 0 z'],
    cords: ['M80 56 h26 q8 0 8 -7 q0 -7 -8 -7 h-12 q-5 0 -5 -5'],
    details: ['M77 53 v6 M80 53 v6'],
    eyes: [
      [91, 29],
      [97, 29],
    ],
    mouth: [94, 34],
  },
  krempeldrache: {
    fill: '#d9774a',
    body: ['M84 57 q-5 -12 2 -21 l-3 -6 l7 3 l3 -8 l4 6 l4 -6 l3 8 l7 -3 l-3 6 q7 9 2 21 z'],
    details: ['M90 57 v-4 M108 57 v-4'],
    eyes: [
      [94, 41],
      [104, 41],
    ],
    mouth: [99, 49],
  },
  papierschleim: {
    fill: '#9ccf6a',
    body: [
      'M82 58 q-2 -9 7 -14 q4 -3 5 -11 q2 -7 7 -1 q1 8 6 12 q9 5 7 14 z',
      'M104 50 l7 -2 l1.5 6 l-7 2 z',
    ],
    eyes: [
      [95, 43],
      [103, 43],
    ],
    mouth: [99, 50],
  },
}
