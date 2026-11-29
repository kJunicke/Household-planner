<script setup lang="ts">
/**
 * Die **Daily Quests** oben auf der Pinnwand: je Quest ein Aushang, wie ein
 * Steckbrief in den Kork gepinnt. Persönlich und für einen Tag. Erledigt wird
 * sie wie jeder Zettel: am Eselsohr nach unten **abreißen**; danach hängt der
 * Fetzen unter der Wand und klebt sie zurück. Die Kreise unten zeigen, wer sie
 * heute schon geschafft hat. Logik und Buchung: `lib/dailyQuests.ts`.
 *
 * Jeden Tag steht ein anderes Monster auf dem Aushang (`monsterOfDay`); seine
 * Zeichnung liegt hier in `MONSTER_ART`.
 *
 * Kompakt gehalten: am Telefon eine Karte über die ganze Zeile, höchstens
 * rund ein Fünftel der Bildschirmhöhe (Kilians Vorgabe) — die Zettel darunter
 * sind die Hauptsache.
 */
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import {
  DAILY_QUESTS,
  monsterOfDay,
  questBookingTitle,
  questDoneToday,
  type DailyQuest,
} from '@/lib/dailyQuests'
import { flyPoints } from '@/lib/pointsFlight'
import { useTearGesture } from '@/composables/useTearGesture'
import { offerScrap } from '@/composables/useTornScrap'
import { useAuthStore } from '@/stores/authStore'
import { useHouseholdStore } from '@/stores/householdStore'
import { useTaskStore } from '@/stores/taskStore'

const authStore = useAuthStore()
const householdStore = useHouseholdStore()
const taskStore = useTaskStore()

// Um Mitternacht muss die Quest von selbst wieder offen stehen (und das neue
// Monster da sein), auch wenn die Wand die ganze Nacht offen war.
const now = ref(new Date())
let clock: ReturnType<typeof setInterval> | undefined
const tick = () => (now.value = new Date())
onMounted(() => {
  clock = setInterval(tick, 60_000)
  document.addEventListener('visibilitychange', tick)
})
onUnmounted(() => {
  clearInterval(clock)
  document.removeEventListener('visibilitychange', tick)
})

const monster = computed(() => monsterOfDay(now.value))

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

const MONSTER_ART: Record<string, MonsterArt> = {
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

const art = computed(() => MONSTER_ART[monster.value.id] ?? MONSTER_ART.kruemel!)

/** Die bösen Brauen: über jedem Auge schräg zur Mitte hin abfallend. */
const browOf = ([x, y]: [number, number]) => {
  const inward = x < art.value.mouth[0] ? 1 : -1
  return { x1: x - 3 * inward, y1: y - 6, x2: x + 2 * inward, y2: y - 3.5 }
}

const completions = computed(() => householdStore.effectiveWeeklyCompletions)

const doneBy = (quest: DailyQuest, userId: string) =>
  questDoneToday(completions.value, quest, userId, now.value)

const isDone = (quest: DailyQuest) => {
  const me = authStore.user?.id
  return me ? doneBy(quest, me) : false
}

/** Welche Szene gerade zuschlägt; ein neuer Tipp startet den Hieb neu. */
const striking = ref(new Set<string>())
const strikeTimers = new Map<string, ReturnType<typeof setTimeout>>()
const STRIKE_MS = 450

const strike = async (quest: DailyQuest) => {
  clearTimeout(strikeTimers.get(quest.id))
  if (striking.value.has(quest.id)) {
    const off = new Set(striking.value)
    off.delete(quest.id)
    striking.value = off
    // Erst neu zeichnen lassen, sonst startet die CSS-Animation nicht von vorn.
    await nextTick()
    await new Promise(requestAnimationFrame)
  }
  striking.value = new Set(striking.value).add(quest.id)
  strikeTimers.set(
    quest.id,
    setTimeout(() => {
      const next = new Set(striking.value)
      next.delete(quest.id)
      striking.value = next
    }, STRIKE_MS),
  )
}
onUnmounted(() => strikeTimers.forEach((t) => clearTimeout(t)))

/** Gegen den Doppelgriff: die Buchung braucht zwei Anfragen, bis die Woche sie kennt. */
const pending = ref(new Set<string>())

/**
 * Abgerissen: die Quest wird gebucht, die Punkte fliegen, und der Fetzen
 * bietet das Zurückkleben an. Das löscht die gebuchte Erledigung wieder; die
 * Quick-Aufgabe dazu ist ohnehin gelöscht angelegt und bleibt unsichtbar.
 */
const complete = async (quest: DailyQuest, handle: HTMLElement) => {
  if (pending.value.has(quest.id) || isDone(quest)) return
  const rect = handle.getBoundingClientRect()
  pending.value = new Set(pending.value).add(quest.id)
  try {
    const booked = await taskStore.createQuickTask(
      { title: questBookingTitle(quest), effort: quest.points },
      { quiet: true },
    )
    if (!booked) return
    flyPoints(`+${quest.points} P`, { x: rect.left + rect.width / 2, y: rect.top })
    offerScrap({
      taskId: booked.task.task_id,
      title: questBookingTitle(quest),
      points: quest.points,
      undo: () => taskStore.deleteCompletion(booked.completionId, { quiet: true }),
    })
  } finally {
    const next = new Set(pending.value)
    next.delete(quest.id)
    pending.value = next
  }
}

const {
  activeId: tearActiveId,
  pull: tearPull,
  tearDistance,
  onPointerDown: onTearDown,
  onPointerMove: onTearMove,
  onPointerUp: onTearUp,
  onPointerCancel: onTearCancel,
  onTouchStart: onTearTouchStart,
  onTouchMove: onTearTouchMove,
  swallowClick: swallowTearClick,
} = useTearGesture({
  onTear: (id, handle) => {
    const quest = DAILY_QUESTS.find((q) => q.id === id)
    if (quest) void complete(quest, handle)
  },
})

/** Ruhelage des Aushangs: leicht schief angepinnt. */
const TILT = -0.6

/** Der Aushang folgt dem Finger, wie ein Zettel beim Abreißen. */
const questStyle = (quest: DailyQuest): Record<string, string> | undefined => {
  if (tearActiveId.value !== quest.id) return undefined
  const pull = tearPull.value
  return {
    transform: `translate(${(pull * 0.1).toFixed(1)}px, ${pull.toFixed(1)}px) rotate(${(TILT + Math.min(6, pull * 0.06)).toFixed(2)}deg)`,
  }
}

const isTearReady = (quest: DailyQuest) =>
  tearActiveId.value === quest.id && tearPull.value >= tearDistance
</script>

<template>
  <section class="quest-board" aria-label="Daily Quests">
    <article
      v-for="quest in DAILY_QUESTS"
      :key="quest.id"
      class="quest"
      :class="{
        'quest--done': isDone(quest),
        'quest--tearing': tearActiveId === quest.id,
        'quest--tear-ready': isTearReady(quest),
      }"
      :style="questStyle(quest)"
    >
      <span class="quest-pin" aria-hidden="true"></span>

      <!-- Der Punkte-Sticker wie an jedem Zettel; darunter, was davon Bonus ist. -->
      <span class="quest-sticker" :title="`${quest.points} Punkte, davon ${quest.bonus} Bonus`">
        <span class="quest-points">{{ quest.points }}</span>
        <span class="quest-bonus">+{{ quest.bonus }} Bonus</span>
      </span>

      <!-- Die Szene: ein Strichmännchen mit Schwert bricht zum Monster des
           Tages auf. Erledigt reckt es das Schwert, das Monster liegt k.o.
           daneben. Ein Tipp: das Männchen schlägt zu (nur Spaß, bucht nichts). -->
      <svg
        class="quest-scene"
        :class="{ 'quest-scene--strike': striking.has(quest.id) }"
        viewBox="0 0 120 64"
        aria-hidden="true"
        @click="strike(quest)"
      >
        <g class="quest-path">
          <line x1="34" y1="58" x2="74" y2="58" />
        </g>

        <!-- Äußere Gruppe: der Ausfallschritt beim Zuschlagen; innen läuft der
             Marsch weiter, ohne dass sich die beiden Transformationen schlagen. -->
        <g v-if="!isDone(quest)" class="quest-lunge">
          <g class="quest-hero quest-hero--march">
            <circle cx="18" cy="16" r="6" />
            <line x1="18" y1="22" x2="18" y2="40" />
            <line class="quest-leg quest-leg--a" x1="18" y1="40" x2="11" y2="56" />
            <line class="quest-leg quest-leg--b" x1="18" y1="40" x2="25" y2="56" />
            <line x1="18" y1="28" x2="10" y2="35" />
            <!-- Schwertarm: dreht beim Zuschlagen um die Schulter (18|28). -->
            <g class="quest-sword" style="transform-origin: 18px 28px">
              <line x1="18" y1="28" x2="28" y2="26" />
              <line class="quest-blade" x1="28" y1="26" x2="44" y2="10" />
              <line x1="24" y1="22" x2="32" y2="30" />
            </g>
          </g>
        </g>
        <g v-else class="quest-hero">
          <circle cx="40" cy="16" r="6" />
          <line x1="40" y1="22" x2="40" y2="40" />
          <line x1="40" y1="40" x2="34" y2="56" />
          <line x1="40" y1="40" x2="46" y2="56" />
          <line x1="40" y1="28" x2="31" y2="20" />
          <g class="quest-sword" style="transform-origin: 40px 28px">
            <line x1="40" y1="28" x2="50" y2="20" />
            <line class="quest-blade" x1="50" y1="20" x2="58" y2="2" />
            <line x1="46" y1="14" x2="56" y2="18" />
          </g>
        </g>

        <!-- Das Monster des Tages. Wach knurrt es und zuckt beim Hieb; erledigt
             liegt es erschlagen da — plattgedrückt, schief, Kreuzchen in den
             Augen, die Zunge raus. Süß, nicht grausig. -->
        <g :class="isDone(quest) ? 'quest-ko' : 'quest-monster-hit'">
          <g
            class="quest-monster"
            :class="{ 'quest-monster--dark': art.dark }"
            :style="{ '--monster': art.fill }"
          >
            <path v-for="d in art.cords" :key="`o${d}`" class="quest-cord-line" :d="d" />
            <path v-for="d in art.cords" :key="`c${d}`" class="quest-cord" :d="d" />
            <path v-for="d in art.body" :key="d" class="quest-shape" :d="d" />
            <path v-for="d in art.details" :key="d" class="quest-detail" :d="d" />
            <template v-if="!isDone(quest)">
              <template v-for="eye in art.eyes" :key="eye.join('|')">
                <line class="quest-brow" v-bind="browOf(eye)" />
                <circle class="quest-eye" :cx="eye[0]" :cy="eye[1]" r="1.8" />
              </template>
            </template>
            <template v-else>
              <g v-for="[x, y] in art.eyes" :key="`${x}|${y}`" class="quest-ko-eye">
                <line :x1="x - 2.6" :y1="y - 2.6" :x2="x + 2.6" :y2="y + 2.6" />
                <line :x1="x + 2.6" :y1="y - 2.6" :x2="x - 2.6" :y2="y + 2.6" />
              </g>
              <path class="quest-tongue" :d="`M${art.mouth[0] - 2} ${art.mouth[1]} q2 5 4 0 z`" />
            </template>
          </g>
        </g>
        <g v-if="isDone(quest)" class="quest-spoils">
          <text x="92" y="18" text-anchor="middle">✦</text>
          <text x="108" y="14" text-anchor="middle">✧</text>
          <text x="20" y="40" text-anchor="middle">✦</text>
        </g>
      </svg>

      <div class="quest-body">
        <span class="quest-kicker">⚔ Daily Quest</span>
        <h3 class="quest-title">{{ quest.title }}</h3>
        <p class="quest-story">{{ monster.story }}</p>

        <footer class="quest-foot">
          <!-- Wer sie heute schon hat: je Mitglied ein Kreis in seiner Farbe,
               gefüllt mit Haken, sobald erfüllt. Initialen statt Namen — Platz. -->
          <ul class="quest-party" aria-label="Heute erfüllt von">
            <li
              v-for="member in householdStore.householdMembers"
              :key="member.user_id"
              class="quest-member"
              :class="{ 'quest-member--done': doneBy(quest, member.user_id) }"
              :style="{ '--member': member.user_color }"
              :title="`${member.display_name}: ${doneBy(quest, member.user_id) ? 'erfüllt' : 'offen'}`"
            >
              <i v-if="doneBy(quest, member.user_id)" class="bi bi-check-lg" aria-hidden="true"></i>
              <template v-else>{{ member.display_name.slice(0, 1).toUpperCase() }}</template>
            </li>
          </ul>
          <span v-if="isDone(quest)" class="quest-stamp">Besiegt</span>
        </footer>
      </div>

      <!-- Erledigen wie an jedem Zettel: das Eselsohr nach unten abreißen.
           Erledigt gibt es nichts mehr abzureißen; zurück geht es über den
           Fetzen unter der Wand. -->
      <button
        v-if="!isDone(quest)"
        class="quest-ear"
        :disabled="pending.has(quest.id)"
        :title="`„${quest.title}“ nach unten abreißen`"
        @pointerdown="onTearDown(quest.id, $event)"
        @pointermove="onTearMove"
        @pointerup="onTearUp"
        @pointercancel="onTearCancel"
        @touchstart.passive="onTearTouchStart"
        @touchmove="onTearTouchMove"
        @click="swallowTearClick"
      ></button>
    </article>
  </section>
</template>

<style scoped>
/* Liegt IN der Wand (`WallView`): der Kork kommt von dort, hier keiner. */
.quest-board {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px 12px 6px;
}

/* Der Aushang: altes Pergament, leicht schief in den Kork gepinnt. Szene
   links, Text rechts — eine flache Karte über die ganze Zeile. */
.quest {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 520px;
  width: 100%;
  box-sizing: border-box;
  margin: 0 auto;
  padding: 12px 12px 10px 8px;
  color: var(--pw-ink);
  background:
    radial-gradient(ellipse at 20% 0%, rgba(255, 255, 255, 0.55), transparent 60%),
    radial-gradient(ellipse at 100% 100%, rgba(150, 105, 45, 0.22), transparent 55%), #f3e2b8;
  border: 2px solid transparent;
  box-shadow: var(--pw-shadow);
  transform: rotate(-0.6deg);
}

/* Am Finger: hebt ab wie ein Zettel beim Abreißen. */
.quest--tearing {
  z-index: 800;
  box-shadow: var(--pw-shadow-lift);
}
/* Weit genug gezogen: Loslassen erledigt — derselbe gestrichelte Rand wie am Zettel. */
.quest--tear-ready {
  border-style: dashed;
  border-color: var(--pw-line);
}

/* Eine Reißzwecke oben mittig, wie an den Zetteln. */
.quest-pin {
  position: absolute;
  top: -7px;
  left: 50%;
  width: 14px;
  height: 14px;
  margin-left: -7px;
  border-radius: 50%;
  background: #b3412e;
  box-shadow:
    inset -2px -2px 0 rgba(0, 0, 0, 0.25),
    1px 2px 0 rgba(36, 31, 26, 0.4);
}

/* Der Punkte-Sticker: dieselbe Form wie an einem Zettel mit 3 Punkten
   (Quadrat, `.points--s2` in WallNote), dazu ein Bonus-Bändchen darunter. */
.quest-sticker {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
}
.quest-points {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 7px;
  background: #bcd3e8;
  box-shadow: inset 0 0 0 1.5px rgba(36, 31, 26, 0.35);
  transform: rotate(-6deg);
  font-size: 15px;
  font-weight: 900;
  line-height: 1;
  filter: drop-shadow(1.5px 2px 0 rgba(36, 31, 26, 0.35));
}
.quest-bonus {
  padding: 0 4px;
  border: 1.2px solid var(--pw-line);
  border-radius: 999px;
  background: #f4cf4a;
  font-size: 0.56rem;
  font-weight: 900;
  white-space: nowrap;
  transform: rotate(3deg);
}

.quest-scene {
  flex: 0 0 auto;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  width: 92px;
  height: 50px;
  stroke: var(--pw-ink);
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
  fill: none;
}

/* Rechts bleibt die Spalte für Sticker und Eselsohr frei. */
.quest-body {
  flex: 1;
  min-width: 0;
  padding-right: 38px;
}

.quest-kicker {
  display: block;
  font-size: 0.62rem;
  font-weight: 900;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #7a3b1d;
}

.quest-path line {
  stroke: rgba(36, 31, 26, 0.45);
  stroke-dasharray: 4 6;
  stroke-width: 2;
}

.quest-blade {
  stroke: #5c6f86;
  stroke-width: 3;
}

/* Das Monster: Farbe je Monster (`--monster`), Umriss in Tinte. Schnüre
   (Schlange, Tentakel) sind zwei Striche übereinander: Tinte breit, Farbe
   schmaler darauf — so haben auch sie einen Umriss. */
.quest-shape {
  fill: var(--monster);
  stroke: var(--pw-ink);
  stroke-width: 2;
}
.quest-cord-line {
  stroke: var(--pw-ink);
  stroke-width: 8;
}
.quest-cord {
  stroke: var(--monster);
  stroke-width: 4.4;
}
.quest-detail {
  stroke: var(--pw-ink);
  stroke-width: 1.6;
}
.quest-eye {
  fill: #fff6c2;
  stroke: none;
}
.quest-brow {
  stroke-width: 2;
}
.quest-monster--dark .quest-eye {
  fill: var(--pw-ink);
}

.quest-spoils text {
  fill: #c9971b;
  stroke: none;
  font-size: 12px;
}

/* Der Marsch: das Männchen wippt voran, die Beine schwingen. */
.quest-hero--march {
  animation: quest-march 1.6s ease-in-out infinite;
}
.quest-leg {
  transform-box: fill-box;
  transform-origin: top center;
}
.quest-leg--a {
  animation: quest-step 0.8s ease-in-out infinite alternate;
}
.quest-leg--b {
  animation: quest-step 0.8s ease-in-out infinite alternate-reverse;
}
.quest-monster {
  transform-box: fill-box;
  transform-origin: bottom center;
  animation: quest-growl 2.4s ease-in-out infinite;
}

/* K.o.: plattgedrückt und umgekippt, ohne Knurren. */
.quest-ko {
  transform-box: fill-box;
  transform-origin: bottom center;
  transform: rotate(-12deg) scale(1.08, 0.78);
}
.quest-ko .quest-monster {
  animation: none;
}
.quest-ko-eye line {
  stroke: #fff6c2;
  stroke-width: 1.8;
}
.quest-monster--dark .quest-ko-eye line {
  stroke: var(--pw-ink);
}
.quest-tongue {
  fill: #e98a9a;
  stroke: var(--pw-ink);
  stroke-width: 1;
}

@keyframes quest-march {
  0%,
  100% {
    transform: translate(0, 0);
  }
  50% {
    transform: translate(6px, -2px);
  }
}
@keyframes quest-step {
  from {
    transform: rotate(-14deg);
  }
  to {
    transform: rotate(14deg);
  }
}
@keyframes quest-growl {
  0%,
  100% {
    transform: scale(1);
  }
  50% {
    transform: scale(1.06, 0.95);
  }
}

/* Der Hieb: Ausfallschritt nach vorn, das Schwert saust herab, das Monster
   zuckt weg. Am erledigten Aushang reckt das Männchen das Schwert. */
.quest-sword {
  transform-box: view-box;
}
.quest-scene--strike .quest-lunge {
  animation: quest-lunge 450ms ease-out;
}
.quest-scene--strike .quest-sword {
  animation: quest-swing 450ms ease-out;
}
.quest-monster-hit {
  transform-box: fill-box;
  transform-origin: bottom center;
}
.quest-scene--strike .quest-monster-hit {
  animation: quest-flinch 450ms ease-out;
}
.quest--done .quest-scene--strike .quest-sword {
  animation: quest-cheer 450ms ease-out;
}

@keyframes quest-lunge {
  0%,
  100% {
    transform: translateX(0);
  }
  40% {
    transform: translateX(26px);
  }
}
@keyframes quest-swing {
  0%,
  100% {
    transform: rotate(0);
  }
  20% {
    transform: rotate(-35deg);
  }
  45% {
    transform: rotate(95deg);
  }
}
@keyframes quest-flinch {
  0%,
  30%,
  100% {
    transform: translateX(0);
  }
  50% {
    transform: translateX(7px) rotate(8deg);
  }
  70% {
    transform: translateX(3px) rotate(-4deg);
  }
}
@keyframes quest-cheer {
  0%,
  100% {
    transform: rotate(0);
  }
  50% {
    transform: rotate(-25deg);
  }
}

@media (prefers-reduced-motion: reduce) {
  .quest-hero--march,
  .quest-leg,
  .quest-monster {
    animation: none;
  }
}

.quest-title {
  margin: 1px 0 0;
  font-size: 1rem;
  font-weight: 900;
  line-height: 1.2;
}

/* Die Geschichte des Monsters, höchstens zwei Zeilen. Die Texte sind so kurz
   gehalten, dass sie am Telefon ganz hineinpassen. */
.quest-story {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  overflow: hidden;
  margin: 1px 0 4px;
  font-size: 0.75rem;
  line-height: 1.25;
  font-style: italic;
  color: var(--pw-ink-soft);
}

.quest-foot {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 26px;
}

.quest-party {
  display: flex;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.quest-member {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  font-size: 0.7rem;
  font-weight: 800;
  border: 1.5px dashed var(--member, var(--pw-line));
  border-radius: 50%;
  color: var(--pw-ink-soft);
}

.quest-member--done {
  border-style: solid;
  background: var(--member, #888);
  color: #fff;
}

/* Das Eselsohr: dieselbe Ecke wie am Zettel (WallNote `.ear`), dieselbe
   Geste. `touch-action: none` aus demselben Grund wie dort. */
.quest-ear {
  position: absolute;
  right: 0;
  bottom: 0;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  cursor: grab;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
.quest-ear::before {
  content: '';
  position: absolute;
  right: 0;
  bottom: 0;
  width: 22px;
  height: 22px;
  background: linear-gradient(
    225deg,
    var(--pw-cork) 0 50%,
    rgba(0, 0, 0, 0.16) 50% 54%,
    #e6d3a2 54%
  );
  border-left: 1.2px solid rgba(36, 31, 26, 0.6);
  border-top: 1.2px solid rgba(36, 31, 26, 0.6);
}
.quest-ear::after {
  content: '';
  position: absolute;
  right: 0;
  bottom: 20px;
  width: 24px;
  height: 0;
  border-top: 1.5px dashed rgba(36, 31, 26, 0.45);
}
.quest-ear:active::before {
  width: 26px;
}
.quest--tear-ready .quest-ear::before {
  width: 27px;
}
.quest--tear-ready .quest-ear::after {
  border-top-color: var(--pw-accent);
  border-top-width: 2.5px;
}

/* Erledigt: ein roter Stempel, wie auf der Wand üblich. */
.quest-stamp {
  flex-shrink: 0;
  margin-left: auto;
  padding: 0 8px;
  border: 2.5px solid #b3412e;
  border-radius: 4px;
  color: #b3412e;
  font-size: 0.85rem;
  font-weight: 900;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  transform: rotate(-8deg);
  opacity: 0.85;
}

.quest--done .quest-title {
  text-decoration: line-through;
  text-decoration-thickness: 2px;
}
</style>
