<script setup lang="ts">
/**
 * Die **Daily Quests** über der Pinnwand: je Quest ein Aushang, wie ein
 * Steckbrief an die Wand gepinnt. Persönlich und für einen Tag — der Knopf
 * erledigt sie für das angemeldete Mitglied; die Punkte unten zeigen, wer sie
 * heute schon geschafft hat. Logik und Buchung: `lib/dailyQuests.ts`.
 *
 * Kompakt gehalten: am Telefon eine Karte über die ganze Zeile, höchstens
 * rund ein Fünftel der Bildschirmhöhe (Kilians Vorgabe) — die Wand darunter
 * ist die Hauptsache.
 */
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { DAILY_QUESTS, questBookingTitle, questDoneToday, type DailyQuest } from '@/lib/dailyQuests'
import { flyPoints } from '@/lib/pointsFlight'
import { useAuthStore } from '@/stores/authStore'
import { useHouseholdStore } from '@/stores/householdStore'
import { useTaskStore } from '@/stores/taskStore'
import { useToastStore } from '@/stores/toastStore'

const authStore = useAuthStore()
const householdStore = useHouseholdStore()
const taskStore = useTaskStore()
const toastStore = useToastStore()

// Um Mitternacht muss die Quest von selbst wieder offen stehen, auch wenn die
// Wand die ganze Nacht offen war.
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

/** Gegen den Doppeltipp: die Buchung braucht zwei Anfragen, bis die Woche sie kennt. */
const pending = ref(new Set<string>())

const complete = async (quest: DailyQuest, event: MouseEvent) => {
  if (pending.value.has(quest.id) || isDone(quest)) return
  const button = event.currentTarget as HTMLElement
  const rect = button.getBoundingClientRect()
  pending.value = new Set(pending.value).add(quest.id)
  try {
    const booked = await taskStore.createQuickTask(
      { title: questBookingTitle(quest), effort: quest.points },
      { quiet: true },
    )
    if (!booked) return
    flyPoints(`+${quest.points} P`, { x: rect.left + rect.width / 2, y: rect.top })
    toastStore.showToast(`Quest erfüllt: ${quest.title}`, 'success', 3000)
  } finally {
    const next = new Set(pending.value)
    next.delete(quest.id)
    pending.value = next
  }
}
</script>

<template>
  <section class="quest-board" aria-label="Daily Quests">
    <article
      v-for="quest in DAILY_QUESTS"
      :key="quest.id"
      class="quest"
      :class="{ 'quest--done': isDone(quest) }"
    >
      <span class="quest-pin quest-pin--l" aria-hidden="true"></span>
      <span class="quest-pin quest-pin--r" aria-hidden="true"></span>

      <!-- Die Szene: ein Strichmännchen mit Schwert bricht zum Monster auf.
           Erledigt reckt es das Schwert, das Monster liegt k.o. daneben. -->
      <!-- Ein Tipp auf die Szene: das Männchen schlägt zu (nur Spaß, bucht nichts). -->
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

        <!-- Das Krümelmonster: ein zotteliger Staubballen mit bösen Augen. -->
        <g v-if="!isDone(quest)" class="quest-monster-hit">
          <g class="quest-monster">
            <path
              d="M86 56 q-6 -2 -6 -10 q-4 -6 2 -12 q0 -8 9 -9 q6 -6 13 -1 q8 -1 10 7 q7 4 4 12 q3 8 -5 12 q-4 3 -10 1 q-5 3 -10 0 q-4 2 -7 0 z"
            />
            <line class="quest-brow" x1="90" y1="36" x2="96" y2="39" />
            <line class="quest-brow" x1="108" y1="36" x2="102" y2="39" />
            <circle class="quest-eye" cx="94" cy="42" r="1.8" />
            <circle class="quest-eye" cx="104" cy="42" r="1.8" />
          </g>
        </g>
        <!-- Erledigt: das Monster liegt erschlagen da — plattgedrückt, schief,
             Kreuzchen in den Augen, die Zunge raus, Sternchen überm Kopf. Süß,
             nicht grausig. -->
        <g v-else class="quest-monster quest-monster--ko">
          <path
            d="M86 56 q-6 -2 -6 -10 q-4 -6 2 -12 q0 -8 9 -9 q6 -6 13 -1 q8 -1 10 7 q7 4 4 12 q3 8 -5 12 q-4 3 -10 1 q-5 3 -10 0 q-4 2 -7 0 z"
          />
          <g class="quest-ko-eye">
            <line x1="91" y1="39" x2="97" y2="45" />
            <line x1="97" y1="39" x2="91" y2="45" />
            <line x1="101" y1="39" x2="107" y2="45" />
            <line x1="107" y1="39" x2="101" y2="45" />
          </g>
          <path class="quest-tongue" d="M97 49 q2 5 4 0 z" />
        </g>
        <g v-if="isDone(quest)" class="quest-spoils">
          <text x="92" y="22" text-anchor="middle">✦</text>
          <text x="106" y="18" text-anchor="middle">✧</text>
          <text x="20" y="40" text-anchor="middle">✦</text>
        </g>
      </svg>

      <div class="quest-body">
        <header class="quest-head">
          <span class="quest-kicker">⚔ Daily Quest</span>
          <span class="quest-reward">+{{ quest.points }} Bonuspunkt</span>
        </header>

        <h3 class="quest-title">{{ quest.title }}</h3>
        <p class="quest-story">{{ quest.story }}</p>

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
          <button
            v-if="!isDone(quest)"
            type="button"
            class="btn btn-primary quest-go"
            :disabled="pending.has(quest.id)"
            @click="complete(quest, $event)"
          >
            Quest erfüllt
          </button>
          <span v-else class="quest-stamp">Besiegt</span>
        </footer>
      </div>
    </article>
  </section>
</template>

<style scoped>
.quest-board {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 8px 4px 12px;
}

/* Der Aushang: altes Pergament, leicht schief an die Wand gepinnt. Szene
   links, Text rechts — eine flache Karte über die ganze Zeile. */
.quest {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: 520px;
  width: 100%;
  margin: 0 auto;
  padding: 12px 12px 12px 8px;
  color: var(--pw-ink);
  background:
    radial-gradient(ellipse at 20% 0%, rgba(255, 255, 255, 0.55), transparent 60%),
    radial-gradient(ellipse at 100% 100%, rgba(150, 105, 45, 0.22), transparent 55%), #f3e2b8;
  border: 2px solid var(--pw-line);
  box-shadow: var(--pw-shadow);
  transform: rotate(-0.6deg);
  /* Gerissene Unterkante, wie abgerissen vom Block des Questgebers. */
  clip-path: polygon(
    0 0,
    100% 0,
    100% 94%,
    94% 100%,
    86% 95%,
    76% 100%,
    64% 95%,
    52% 100%,
    40% 95%,
    28% 100%,
    16% 95%,
    6% 100%,
    0 94%
  );
}

.quest-pin {
  position: absolute;
  top: 5px;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: #b3412e;
  box-shadow:
    inset -2px -2px 0 rgba(0, 0, 0, 0.25),
    1px 2px 0 rgba(36, 31, 26, 0.4);
}
.quest-pin--l {
  left: 6px;
}
.quest-pin--r {
  right: 6px;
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
  fill: none;
}

.quest-body {
  flex: 1;
  min-width: 0;
}

.quest-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding-right: 10px;
}

.quest-kicker {
  font-size: 0.62rem;
  font-weight: 900;
  letter-spacing: 0.16em;
  text-transform: uppercase;
  color: #7a3b1d;
}

.quest-reward {
  font-size: 0.66rem;
  font-weight: 800;
  padding: 0 6px;
  border: 1.5px solid var(--pw-line);
  border-radius: 999px;
  background: #f4cf4a;
  transform: rotate(3deg);
  white-space: nowrap;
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

.quest-monster path {
  fill: #8c7a66;
  stroke: var(--pw-ink);
  stroke-width: 2;
}
.quest-eye {
  fill: #fff6c2;
  stroke: none;
}
.quest-brow {
  stroke-width: 2;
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
.quest-monster--ko {
  animation: none;
  transform: rotate(-12deg) scale(1.08, 0.78);
}
.quest-ko-eye line {
  stroke: #fff6c2;
  stroke-width: 1.8;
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

/* Eine Zeile Geschichte; sie ist Stimmung, kein Inhalt. */
.quest-story {
  margin: 0 0 4px;
  font-size: 0.75rem;
  font-style: italic;
  color: var(--pw-ink-soft);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.quest-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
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

.quest-go {
  flex-shrink: 0;
  min-height: 40px;
  padding: 0.3rem 0.8rem;
  font-size: 0.85rem;
}

/* Erledigt: ein roter Stempel, wie auf der Wand üblich. */
.quest-stamp {
  flex-shrink: 0;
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
