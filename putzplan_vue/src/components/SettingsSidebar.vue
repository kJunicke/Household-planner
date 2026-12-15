<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/authStore'
import { useHouseholdStore } from '../stores/householdStore'
import { DEFAULT_MEMBER_COLOR } from '../lib/memberColors'
import { MIN_WEEKLY_GOAL_POINTS, MAX_WEEKLY_GOAL_POINTS } from '../stores/householdStore'
import { weeklyGoalError } from '../lib/weeklyGoalForm'
import WeeklyGoalConfirmModal from './WeeklyGoalConfirmModal.vue'
import LogoutConfirmModal from './LogoutConfirmModal.vue'
import PointBenchmarkSettings from './PointBenchmarkSettings.vue'
import GuestShareOverview from './GuestShareOverview.vue'
import { useShoppingStore } from '../stores/shoppingStore'
import { usePackingStore } from '../stores/packingStore'
import { useTodoStore } from '../stores/todoStore'
import { normalizeHouseholdName } from '@/lib/householdName'
import HouseholdSection from './settings/HouseholdSection.vue'
import MembersSection from './settings/MembersSection.vue'
import ProfileSection from './settings/ProfileSection.vue'
import WeeklyGoalSection from './settings/WeeklyGoalSection.vue'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
}>()

const router = useRouter()
const authStore = useAuthStore()
const householdStore = useHouseholdStore()

// Der Zustand der Abschnitte liegt hier und nicht in den Abschnitts-
// Komponenten unter `settings/`: der Inhalt der Sidebar wird beim Schließen
// ausgehängt (`v-if` am `<aside>`), Profil-Bearbeitung und laufende
// Speicherungen sollen das aber überdauern wie bisher.
const isEditingName = ref(false)
const newDisplayName = ref('')
const newUserColor = ref('')

const closeSidebar = () => {
  emit('update:open', false)
}

const codeCopied = ref(false)
const copyInviteCode = async () => {
  const code = householdStore.currentHousehold?.invite_code
  if (!code) return
  try {
    await navigator.clipboard.writeText(code)
    codeCopied.value = true
    setTimeout(() => {
      codeCopied.value = false
    }, 2000)
  } catch {
    // Clipboard API not available (e.g. insecure context) — silently ignore
  }
}

// Ungesendete Listen-Änderungen. Packliste und To-do werden dafür angelegt,
// falls ihre Ansicht noch nicht offen war — das liest nur den localStorage.
const shoppingStore = useShoppingStore()
const packingStore = usePackingStore()
const todoStore = useTodoStore()
const pendingMutationCount = computed(
  () =>
    shoppingStore.pendingMutationCount +
    packingStore.pendingMutationCount +
    todoStore.pendingMutationCount,
)
const showLogoutConfirm = ref(false)
// Stand beim Öffnen: sendet die Warteschlange währenddessen, spränge die Zahl
// unter dem Lesen auf 0 und der Text widerspräche sich. Bestätigen meldet ab,
// egal was inzwischen gesendet ist.
const pendingAtOpen = ref(0)

const logout = async () => {
  showLogoutConfirm.value = false
  await authStore.logout()
  closeSidebar()
  router.push('/login')
}

const handleLogout = () => {
  pendingAtOpen.value = pendingMutationCount.value
  if (pendingAtOpen.value > 0) showLogoutConfirm.value = true
  else void logout()
}

const startEditingName = () => {
  newDisplayName.value = householdStore.getCurrentMemberDisplayName()
  const currentMember = householdStore.householdMembers.find(
    (m) => m.user_id === authStore.user?.id,
  )
  newUserColor.value = currentMember?.user_color || DEFAULT_MEMBER_COLOR
  isEditingName.value = true
}

const saveDisplayName = async () => {
  if (!newDisplayName.value.trim()) {
    return
  }

  const result = await householdStore.updateMemberProfile(
    newDisplayName.value.trim(),
    newUserColor.value,
  )
  if (result.success) {
    isEditingName.value = false
  }
}

const cancelEditingName = () => {
  isEditingName.value = false
  newDisplayName.value = ''
}

// ---------------------------------------------------------------
// Haushaltsname
//
// Jedes Mitglied darf umbenennen; der neue Name kommt beim anderen über
// Realtime an (bzw. über `refreshHousehold()` beim Öffnen der Sidebar).
// ---------------------------------------------------------------
const isEditingHouseholdName = ref(false)
const householdNameInput = ref('')
const savingHouseholdName = ref(false)

const householdNameValid = computed(() => normalizeHouseholdName(householdNameInput.value) !== null)

const startEditingHouseholdName = () => {
  householdNameInput.value = householdStore.currentHousehold?.name ?? ''
  isEditingHouseholdName.value = true
}

const cancelEditingHouseholdName = () => {
  isEditingHouseholdName.value = false
}

const saveHouseholdName = async () => {
  if (!householdNameValid.value || savingHouseholdName.value) return
  savingHouseholdName.value = true
  const ok = await householdStore.renameHousehold(householdNameInput.value)
  savingHouseholdName.value = false
  if (ok) isEditingHouseholdName.value = false
}

// ---------------------------------------------------------------
// Wochenziel
//
// Bearbeitet wird bewusst hier und nicht in der Statusleiste: die Änderung
// betrifft alle Mitglieder und soll hinter einer Bestätigung liegen.
// ---------------------------------------------------------------
const goalInput = ref<number | null>(null)
const weekStartInput = ref<number>(1)
const showGoalConfirm = ref(false)
const savingGoal = ref(false)

/** Die Eingabefelder mit dem aktuellen Stand des Haushalts füllen. */
const resetGoalForm = () => {
  goalInput.value = householdStore.weeklyGoalPoints
  weekStartInput.value = householdStore.selectedWeekStartDay
}

const goalError = computed(() =>
  weeklyGoalError(goalInput.value, MIN_WEEKLY_GOAL_POINTS, MAX_WEEKLY_GOAL_POINTS),
)

const goalDirty = computed(
  () =>
    goalInput.value !== householdStore.weeklyGoalPoints ||
    weekStartInput.value !== householdStore.selectedWeekStartDay,
)

const canSaveGoal = computed(() => !goalError.value && goalDirty.value && !savingGoal.value)

/** Tag, ab dem ein geänderter Wochenstart greift — Text der Bestätigung. */
const goalEffectiveFrom = computed(() =>
  householdStore.weekStartEffectiveFrom(weekStartInput.value),
)

const openGoalConfirm = () => {
  if (!canSaveGoal.value) return
  showGoalConfirm.value = true
}

const confirmGoalChange = async () => {
  if (goalError.value || goalInput.value === null) return
  savingGoal.value = true
  const result = await householdStore.updateWeeklyGoalSettings(
    goalInput.value,
    weekStartInput.value,
  )
  savingGoal.value = false
  showGoalConfirm.value = false
  if (!result.success) resetGoalForm()
}

// Beim Öffnen den Stand frisch übernehmen — ein anderes Mitglied kann
// zwischenzeitlich geändert haben. `refreshHousehold()` ist der Rückfallweg,
// falls der Broadcast der Gegenseite verpasst wurde.
watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) {
      showGoalConfirm.value = false
      isEditingHouseholdName.value = false
      return
    }
    resetGoalForm()
    await householdStore.refreshHousehold()
    resetGoalForm()
  },
  { immediate: true },
)

// Ändert ein anderes Mitglied den Wert, während die Sidebar offen ist und
// nichts Eigenes angefangen wurde, zieht das Formular nach.
watch(
  () => [householdStore.weeklyGoalPoints, householdStore.selectedWeekStartDay],
  ([newGoal, newDay], [oldGoal, oldDay]) => {
    // Verglichen wird gegen den **vorherigen** Stand: nur wer nichts Eigenes
    // eingetippt hatte, bekommt den fremden Wert untergeschoben.
    if (goalInput.value === oldGoal && weekStartInput.value === oldDay) {
      goalInput.value = newGoal
      weekStartInput.value = newDay
    }
  },
)

// Close on ESC key
watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      const handleEsc = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          closeSidebar()
        }
      }
      document.addEventListener('keydown', handleEsc)
      return () => document.removeEventListener('keydown', handleEsc)
    }
  },
)

// --- Der ausgelieferte Stand ------------------------------------------------
//
// Zur Bauzeit eingesetzt (→ `define` in `vite.config.ts`), nicht zur Laufzeit
// ermittelt: nur so beschreibt der Wert wirklich das Bundle, das gerade auf
// dem Geraet liegt. Als `const` und nicht als `ref`, weil sich daran nach dem
// Bauen nichts mehr aendert.
const buildCommit = __BUILD_COMMIT__
const buildDate = __BUILD_DATE__
</script>

<template>
  <!-- Teleport to body so the sidebar escapes the sticky header's stacking
       context; otherwise root-level fixed elements (FABs) paint over it. -->
  <Teleport to="body">
    <!-- Backdrop Overlay -->
    <Transition name="backdrop">
      <div v-if="open" class="sidebar-backdrop" @click="closeSidebar" />
    </Transition>

    <!-- Sidebar -->
    <Transition name="slide">
      <aside v-if="open" class="settings-sidebar">
        <!-- Header -->
        <div class="sidebar-header">
          <h2>Einstellungen</h2>
          <button @click="closeSidebar" class="close-btn" aria-label="Schließen">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>

        <!-- Content -->
        <div class="sidebar-content">
          <!-- Haushalt Info Section -->
          <section class="sidebar-section">
            <h3>Haushalt</h3>
            <HouseholdSection
              v-model:name-input="householdNameInput"
              :editing="isEditingHouseholdName"
              :name-valid="householdNameValid"
              :saving="savingHouseholdName"
              :code-copied="codeCopied"
              @start-edit="startEditingHouseholdName"
              @cancel-edit="cancelEditingHouseholdName"
              @save="saveHouseholdName"
              @copy-code="copyInviteCode"
            />
          </section>

          <!-- Mitglieder Section -->
          <section class="sidebar-section">
            <h3>Mitglieder</h3>
            <MembersSection />
          </section>

          <!-- Profil Section -->
          <section class="sidebar-section">
            <h3>Dein Profil</h3>
            <ProfileSection
              v-model:display-name="newDisplayName"
              v-model:user-color="newUserColor"
              :editing="isEditingName"
              @start-edit="startEditingName"
              @save="saveDisplayName"
              @cancel="cancelEditingName"
            />
          </section>

          <!-- Wochenziel Section -->
          <section v-if="householdStore.currentHousehold" class="sidebar-section">
            <h3>Wochenziel</h3>
            <WeeklyGoalSection
              v-model:goal="goalInput"
              v-model:week-start="weekStartInput"
              :error="goalError"
              :can-save="canSaveGoal"
              @save="openGoalConfirm"
            />
          </section>

          <!-- Richtwerte: die Eichung der Punkte, beim Wochenziel -->
          <section v-if="householdStore.currentHousehold" class="sidebar-section">
            <h3>Gastlinks</h3>
            <GuestShareOverview v-if="open" />
          </section>

          <section v-if="householdStore.currentHousehold" class="sidebar-section">
            <h3>Richtwerte</h3>
            <PointBenchmarkSettings />
          </section>
        </div>

        <!-- Footer with Logout -->
        <div class="sidebar-footer">
          <button @click="handleLogout" class="btn btn-danger w-100">
            <i class="bi bi-box-arrow-right"></i> Logout
          </button>

          <!-- Der ausgelieferte Stand. Beantwortet genau eine Frage: laeuft hier
             der Code, den ich gerade teste? Auf dem Homescreen liefert der
             Service Worker sonst unbemerkt die alte Fassung aus.

             `user-select: text`, damit die Kennung beim Melden eines Fehlers
             kopiert werden kann — ueberall sonst in der App ist die Auswahl
             fuer die Gesten abgeschaltet. -->
          <p class="build-stamp" :title="`Stand ${buildDate}, Commit ${buildCommit}`">
            Version {{ buildCommit }} · {{ buildDate }}
          </p>
        </div>
      </aside>
    </Transition>

    <WeeklyGoalConfirmModal
      v-if="showGoalConfirm && goalInput !== null"
      :current-goal-points="householdStore.weeklyGoalPoints"
      :current-week-start-day="householdStore.selectedWeekStartDay"
      :current-week-start="householdStore.currentWeekStart()"
      :new-goal-points="goalInput"
      :new-week-start-day="weekStartInput"
      :current-points="householdStore.weeklyTotalPoints"
      :effective-from="goalEffectiveFrom"
      @close="showGoalConfirm = false"
      @confirm="confirmGoalChange"
    />

    <LogoutConfirmModal
      v-if="showLogoutConfirm"
      :pending-count="pendingAtOpen"
      @close="showLogoutConfirm = false"
      @confirm="logout"
    />
  </Teleport>
</template>

<style scoped>
/* Backdrop */
.sidebar-backdrop {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  z-index: 1040;
  backdrop-filter: blur(2px);
}

.backdrop-enter-active,
.backdrop-leave-active {
  transition: opacity 0.3s ease;
}

.backdrop-enter-from,
.backdrop-leave-to {
  opacity: 0;
}

/* Sidebar */
.settings-sidebar {
  position: fixed;
  top: 0;
  right: 0;
  bottom: 0;
  width: 100%;
  max-width: 380px;
  background: var(--color-background-elevated);
  box-shadow: -4px 0 24px rgba(0, 0, 0, 0.15);
  z-index: 1050;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

@media (max-width: 480px) {
  .settings-sidebar {
    max-width: 100%;
  }
}

.slide-enter-active,
.slide-leave-active {
  transition: transform 0.3s ease;
}

.slide-enter-from,
.slide-leave-to {
  transform: translateX(100%);
}

/* Sidebar Header */
.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacing-lg);
  border-bottom: 1px solid var(--color-border);
  background: var(--color-background);
}

.sidebar-header h2 {
  font-size: 1.25rem;
  font-weight: 700;
  margin: 0;
  color: var(--color-text-primary);
}

.close-btn {
  position: relative;
  background: none;
  border: none;
  font-size: 1.5rem;
  color: var(--color-text-secondary);
  cursor: pointer;
  padding: 0.25rem;
  line-height: 1;
  transition: color 0.2s ease;
}

.close-btn:hover {
  color: var(--color-text-primary);
}

/* Sichtbar kleiner, damit die Kopfzeile ihre Höhe behält; die Trefferfläche wächst
   per Pseudo-Element auf 48px und bleibt im Innenabstand der Kopfzeile. */
.close-btn::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--touch-target-min, 48px);
  height: var(--touch-target-min, 48px);
  transform: translate(-50%, -50%);
}

/* Sidebar Content */
.sidebar-content {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacing-lg);
}

.sidebar-section {
  margin-bottom: var(--spacing-xl);
}

.sidebar-section:last-child {
  margin-bottom: 0;
}

.sidebar-section h3 {
  font-size: 0.875rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--color-text-secondary);
  margin-bottom: var(--spacing-md);
}

/* Sidebar Footer */
.sidebar-footer {
  padding: var(--spacing-lg);
  border-top: 1px solid var(--color-border);
  background: var(--color-background);
}

/* Bewusst leise: die Kennung wird gesucht, wenn man sie braucht, und soll
   sonst nicht mit dem Abmelden um Aufmerksamkeit ringen. Tabellenziffern,
   damit der Commit nicht wie Fliesstext aussieht. */
.build-stamp {
  margin: var(--spacing-sm) 0 0;
  text-align: center;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: var(--color-text-secondary);
  opacity: 0.7;
  user-select: text;
  -webkit-user-select: text;
}
</style>
