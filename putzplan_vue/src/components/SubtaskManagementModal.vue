<script setup lang="ts">
import type { SubtaskEdit, Task } from '@/types/Task'
import { ref, computed, onMounted } from 'vue'
import { TASK_TITLE_MAX_LENGTH } from '@/lib/limits'
import { moveSubtask, type SubtaskOrderChange } from '@/lib/subtaskOrder'
import PointPicker from './PointPicker.vue'

interface Props {
  parentTask: Task
  existingSubtasks: Task[]
  /** Diese Unteraufgabe steht beim Öffnen schon zum Bearbeiten offen (Kranz oben am Zettelchen). */
  initialEditId?: string | null
}

interface Emits {
  (e: 'close'): void
  (
    e: 'createSubtask',
    subtaskData: {
      title: string
      effort: number
      subtask_points_mode: 'checklist' | 'deduct' | 'bonus'
    },
  ): void
  (e: 'updateSubtaskPointsMode', subtaskId: string, mode: 'checklist' | 'deduct' | 'bonus'): void
  (e: 'deleteSubtask', subtaskId: string): void
  (e: 'updateSubtask', subtaskId: string, updates: SubtaskEdit): void
  /** Neue `order_index` der Unteraufgaben, deren Platz sich ändert (→ `moveSubtask`). */
  (e: 'reorderSubtasks', changes: SubtaskOrderChange[]): void
}

const props = defineProps<Props>()
const emit = defineEmits<Emits>()

// Check if parent is a project or daily task
const isProject = computed(() => props.parentTask.task_type === 'project')
const isDailyTask = computed(() => props.parentTask.task_type === 'daily')

// Add Subtask Form
const newSubtaskTitle = ref('')
const newSubtaskEffort = ref<number | null>(null)
const newSubtaskPointsMode = ref<'checklist' | 'deduct' | 'bonus'>('bonus') // Default: bonus (für Daily + Projects)

// Available modes (filtered for projects and daily tasks)
const availableModes = computed(() => {
  if (isProject.value) {
    // Projects: only checklist and bonus allowed
    return ['checklist', 'bonus'] as const
  }
  if (isDailyTask.value) {
    // Daily tasks: only bonus allowed (subtasks are always extra rewards)
    return ['bonus'] as const
  }
  // Regular tasks: all modes allowed
  return ['checklist', 'deduct', 'bonus'] as const
})

// Points Mode descriptions (für Create Form Hint)
const modeDescriptions = {
  checklist: {
    title: '✓ Checkliste',
    description: 'Diese Unteraufgabe gibt keine Punkte',
  },
  deduct: {
    title: '− Abziehen',
    description: 'Aufwand wird von Hauptaufgabe abgezogen',
  },
  bonus: {
    title: '+ Bonus',
    description: 'Gibt zusätzliche Bonuspunkte',
  },
}

// DEDUCT OVERFLOW VALIDATION
// Calculate current total deduct effort from existing subtasks
// (unbewertete zählen 0, wie in `estimateParentPoints`)
const currentDeductSum = computed(() => {
  return props.existingSubtasks
    .filter((s) => s.subtask_points_mode === 'deduct')
    .reduce((sum, s) => sum + (s.effort ?? 0), 0)
})

// Ist die Hauptaufgabe unbewertet, gibt es noch kein Budget — und keine Warnung.
const parentEffort = computed(() => props.parentTask.effort)

// Calculate remaining deduct budget
const remainingDeductBudget = computed(() => {
  return (parentEffort.value ?? 0) - currentDeductSum.value
})

// Check if current deduct sum already exceeds parent effort (config error)
const isDeductOverflow = computed(() => {
  return parentEffort.value !== null && currentDeductSum.value > parentEffort.value
})

// Check if adding this new subtask as deduct would cause overflow
const wouldCauseDeductOverflow = computed(() => {
  if (newSubtaskPointsMode.value !== 'deduct' || parentEffort.value === null) return false
  return currentDeductSum.value + (newSubtaskEffort.value ?? 0) > parentEffort.value
})

const canAddSubtask = computed(() => {
  return newSubtaskTitle.value.trim().length > 0 && newSubtaskEffort.value !== null
})

const handleAddSubtask = () => {
  if (!canAddSubtask.value || newSubtaskEffort.value === null) return

  emit('createSubtask', {
    title: newSubtaskTitle.value.trim(),
    effort: newSubtaskEffort.value,
    subtask_points_mode: newSubtaskPointsMode.value,
  })

  // Reset form
  newSubtaskTitle.value = ''
  newSubtaskEffort.value = null
  newSubtaskPointsMode.value = 'bonus' // Reset to default (bonus für Daily/Projects)
}

const handleClose = () => {
  emit('close')
}

const handlePointsModeChange = (subtaskId: string, mode: 'checklist' | 'deduct' | 'bonus') => {
  emit('updateSubtaskPointsMode', subtaskId, mode)
}

// Bearbeiten: immer nur eine Unteraufgabe zugleich, aufgeklappt in ihrer Zeile.
const editingId = ref<string | null>(null)
const editTitle = ref('')
const editEffort = ref<number | null>(null)
/** Unbewertet geöffnet: dann darf man auch nur umbenennen, ohne zu bewerten. */
const editWasUnrated = ref(false)

const startEdit = (subtask: Task) => {
  editingId.value = subtask.task_id
  editTitle.value = subtask.title
  editEffort.value = subtask.effort
  editWasUnrated.value = subtask.effort === null
}

const canSaveEdit = computed(
  () => editTitle.value.trim().length > 0 && (editEffort.value !== null || editWasUnrated.value),
)

const saveEdit = () => {
  if (!editingId.value || !canSaveEdit.value) return
  const title = editTitle.value.trim()
  emit(
    'updateSubtask',
    editingId.value,
    editEffort.value === null ? { title } : { title, effort: editEffort.value },
  )
  editingId.value = null
}

const initial = props.existingSubtasks.find((s) => s.task_id === props.initialEditId)
if (initial) startEdit(initial)
// Vom Kranz geöffnet: das Formular steht unter „Neue Unteraufgabe“, also hinscrollen.
onMounted(() => {
  if (initial) document.querySelector('.subtask-edit-form')?.scrollIntoView({ block: 'center' })
})

// Die Liste kommt nach `order_index` sortiert (`taskStore.getSubtasks`).
const move = (subtaskId: string, step: -1 | 1) => {
  const changes = moveSubtask(props.existingSubtasks, subtaskId, step)
  if (changes.length > 0) emit('reorderSubtasks', changes)
}

const handleDeleteSubtask = (subtaskId: string) => {
  if (!confirm('Unteraufgabe wirklich löschen?')) return
  emit('deleteSubtask', subtaskId)
}
</script>

<template>
  <Teleport to="body">
    <div class="modal-backdrop" @click="handleClose">
      <div class="modal-content" @click.stop>
        <div class="modal-header">
          <h3 class="modal-title">{{ parentTask.title }} – Unteraufgaben</h3>
          <button class="btn-close" @click="handleClose" aria-label="Schließen"></button>
        </div>

        <div class="modal-body">
          <!-- INFO BANNER (für Projekte + Daily Tasks) -->
          <div v-if="isProject" class="info-banner">
            <span
              >💡 Projekt-Unteraufgaben: Nur <strong>Checkliste</strong> und
              <strong>Bonus</strong> verfügbar</span
            >
          </div>
          <div v-else-if="isDailyTask" class="info-banner daily-banner">
            <span
              >💡 Unteraufgaben für <strong>Alltagsaufgaben</strong> geben sofort
              <strong>Bonus-Punkte</strong> beim Abhaken</span
            >
          </div>

          <!-- DEDUCT OVERFLOW WARNING -->
          <div v-if="isDeductOverflow" class="warning-banner">
            <span
              >⚠️ <strong>Deduct-Überlauf!</strong> Abzieh-Unteraufgaben ({{ currentDeductSum }})
              übersteigen Hauptaufwand ({{ parentTask.effort }}). Parent-Task gibt 0 Punkte!</span
            >
          </div>
          <div v-else-if="wouldCauseDeductOverflow" class="warning-banner">
            <span
              >⚠️ Diese Unteraufgabe würde das Deduct-Budget überschreiten. Verbleibend:
              <strong>{{ remainingDeductBudget }}</strong> Punkte</span
            >
          </div>

          <!-- SECTION 1: Add New Subtask -->
          <div class="section">
            <h4 class="section-title">Neue Unteraufgabe</h4>
            <div class="add-subtask-form">
              <input
                type="text"
                class="form-control"
                v-model="newSubtaskTitle"
                :maxlength="TASK_TITLE_MAX_LENGTH"
                placeholder="Name der Unteraufgabe"
                @keyup.enter="handleAddSubtask"
              />
              <!-- Points Mode Selector (nur wenn mehr als 1 Option) -->
              <div v-if="availableModes.length > 1" class="form-column">
                <label class="form-label-block">Punktemodus:</label>
                <div class="points-mode-selector">
                  <label
                    v-for="mode in availableModes"
                    :key="mode"
                    class="mode-option-compact"
                    :class="{ active: newSubtaskPointsMode === mode }"
                  >
                    <input
                      type="radio"
                      :value="mode"
                      v-model="newSubtaskPointsMode"
                      name="newSubtaskPointsMode"
                    />
                    <span class="mode-icon">{{
                      modeDescriptions[mode].title.substring(0, 1)
                    }}</span>
                    <span class="mode-text">{{ modeDescriptions[mode].title.substring(2) }}</span>
                  </label>
                </div>
              </div>

              <!-- Effort Selector (immer anzeigen bei Daily, da nur Bonus) -->
              <div class="form-column">
                <label class="form-label-block">Punkte:</label>
                <PointPicker v-model="newSubtaskEffort" kind="standard" />
              </div>

              <button
                class="btn btn-sm btn-primary"
                :disabled="!canAddSubtask"
                @click="handleAddSubtask"
              >
                + Hinzufügen
              </button>
            </div>
          </div>

          <!-- SECTION 2: Existing Subtasks -->
          <div v-if="existingSubtasks.length > 0" class="section">
            <h4 class="section-title">Bestehende Unteraufgaben ({{ existingSubtasks.length }})</h4>
            <div class="subtasks-list">
              <div
                v-for="(subtask, index) in existingSubtasks"
                :key="subtask.task_id"
                class="subtask-item"
              >
                <div class="subtask-preview" :class="{ completed: subtask.completed }">
                  <div class="order-btns">
                    <button
                      class="order-btn"
                      :disabled="index === 0"
                      aria-label="Nach oben"
                      @click="move(subtask.task_id, -1)"
                    >
                      <i class="bi bi-chevron-up"></i>
                    </button>
                    <button
                      class="order-btn"
                      :disabled="index === existingSubtasks.length - 1"
                      aria-label="Nach unten"
                      @click="move(subtask.task_id, 1)"
                    >
                      <i class="bi bi-chevron-down"></i>
                    </button>
                  </div>
                  <button class="subtask-edit-trigger" @click="startEdit(subtask)">
                    <span class="subtask-title">{{ subtask.title }}</span>
                    <span class="subtask-effort">{{ subtask.effort ?? 'unbewertet' }}</span>
                    <i class="bi bi-pencil subtask-edit-icon"></i>
                  </button>

                  <!-- Points Mode Selector für existierende Subtasks (nur wenn nicht Daily).
                     Dieselben Modi wie beim Anlegen: unter Projekten kein deduct —
                     die DB weist das seit 20261102120000 ab (trg_guard_task_type). -->
                  <div v-if="!isDailyTask" class="subtask-mode-selector">
                    <button
                      v-for="mode in availableModes"
                      :key="mode"
                      class="mode-btn"
                      :class="{ active: subtask.subtask_points_mode === mode }"
                      @click="handlePointsModeChange(subtask.task_id, mode)"
                      :title="modeDescriptions[mode].title"
                    >
                      {{ modeDescriptions[mode].title.substring(0, 1) }}
                    </button>
                  </div>

                  <button
                    class="delete-subtask-btn"
                    @click="handleDeleteSubtask(subtask.task_id)"
                    title="Unteraufgabe löschen"
                  >
                    <i class="bi bi-trash"></i>
                  </button>
                </div>
                <div v-if="editingId === subtask.task_id" class="subtask-edit-form">
                  <input
                    type="text"
                    class="form-control"
                    v-model="editTitle"
                    :maxlength="TASK_TITLE_MAX_LENGTH"
                    aria-label="Name der Unteraufgabe"
                  />
                  <PointPicker v-model="editEffort" kind="standard" />
                  <div class="subtask-edit-actions">
                    <button class="btn btn-sm btn-secondary" @click="editingId = null">
                      Abbrechen
                    </button>
                    <button
                      class="btn btn-sm btn-primary"
                      :disabled="!canSaveEdit"
                      @click="saveEdit"
                    >
                      Speichern
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="modal-footer">
          <button class="btn btn-secondary" @click="handleClose">Schließen</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* Info Banner */
.info-banner {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: var(--bs-info-bg-subtle, #cfe2ff);
  border: 1px solid var(--bs-info-border-subtle, #9ec5fe);
  border-radius: var(--radius-md);
  color: var(--bs-info-text, #084298);
  font-size: 0.875rem;
  margin-bottom: 1rem;
}

.info-banner.daily-banner {
  background: var(--bs-success-bg-subtle, #d1e7dd);
  border-color: var(--bs-success-border-subtle, #a3cfbb);
  color: var(--bs-success-text, #0a3622);
}

/* Warning Banner (Deduct Overflow) */
.warning-banner {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  background: var(--bs-warning-bg-subtle, #fff3cd);
  border: 1px solid var(--bs-warning-border-subtle, #ffda6a);
  border-radius: var(--radius-md);
  color: var(--bs-warning-text, #664d03);
  font-size: 0.875rem;
  margin-bottom: 1rem;
}

/* Section Styling */
.section {
  margin-bottom: 1.5rem;
  padding-bottom: 1.5rem;
  border-bottom: 1px solid var(--color-border);
}

.section:last-child {
  margin-bottom: 0;
  padding-bottom: 0;
  border-bottom: none;
}

.section-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--color-text-primary);
  margin-bottom: 0.75rem;
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

/* Points Mode Options */
.mode-options {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.mode-option {
  display: flex;
  align-items: flex-start;
  gap: 0.75rem;
  padding: 1rem;
  border: 2px solid var(--color-border);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all var(--transition-base);
  background: var(--color-background);
}

.mode-option:hover {
  border-color: var(--color-primary);
  background: var(--color-background-elevated);
}

.mode-option.active {
  border-color: var(--color-primary);
  background: var(--color-primary);
  box-shadow: 0 0 0 3px rgba(13, 110, 253, 0.15);
}

.mode-option.active .mode-title,
.mode-option.active .mode-description,
.mode-option.active .mode-example {
  color: white;
}

.mode-option.active .mode-example {
  background: rgba(255, 255, 255, 0.15);
  border-left-color: white;
}

.mode-option input[type='radio'] {
  margin-top: 0.125rem;
  cursor: pointer;
  flex-shrink: 0;
}

.mode-content {
  flex: 1;
}

.mode-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.5rem;
}

.mode-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--color-text-primary);
}

.mode-description {
  font-size: 0.875rem;
  color: var(--color-text-secondary);
  margin-bottom: 0.5rem;
}

.mode-example {
  font-size: 0.8125rem;
  color: var(--color-text-secondary);
  font-style: italic;
  margin: 0;
  padding: 0.5rem;
  background: var(--color-background-muted);
  border-radius: var(--radius-sm);
  border-left: 3px solid var(--color-primary);
}

/* Existing Subtasks List */
.subtasks-list {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.subtask-preview {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.625rem 0.875rem;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  transition: all var(--transition-base);
}

.subtask-preview:hover {
  background: var(--color-background-muted);
}

.subtask-preview.completed {
  opacity: 0.6;
}

.subtask-preview.completed .subtask-title {
  text-decoration: line-through;
}

.subtask-preview .subtask-title {
  flex: 1;
  font-size: 0.875rem;
  color: var(--color-text-primary);
}

.subtask-preview .subtask-effort {
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--color-text-secondary);
  background: var(--color-background-elevated);
  padding: 0.25rem 0.625rem;
  border-radius: var(--radius-sm);
}

/* Bearbeiten und Reihenfolge. Pfeile, Name und Punkte stehen in der ersten
   Zeile; Punktmodus und Löschen brechen darunter um — am Telefon verdeckten
   sie sonst den Namen. */
.subtask-preview {
  flex-wrap: wrap;
  gap: 0.5rem;
}

.subtask-preview .subtask-edit-trigger {
  /* Platz neben den Pfeilen (2,75rem + Abstand), damit der Name bei ihnen bleibt. */
  flex: 1 1 calc(100% - 3.5rem);
}

.order-btns {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
}

.order-btn {
  /* Zwei Pfeile übereinander zusammen so hoch wie ein Knopf daneben; breit,
     damit der Daumen sie trotzdem trifft. */
  width: 2.75rem;
  height: calc(var(--touch-target-min) / 2 + 2px);
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  background: none;
  color: var(--color-text-secondary);
  padding: 0;
}

.order-btn:disabled {
  opacity: 0.25;
}

.subtask-edit-trigger {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  border: none;
  background: none;
  padding: 0;
  text-align: left;
  min-height: var(--touch-target-min);
}

.subtask-edit-icon {
  font-size: 0.75rem;
  color: var(--color-text-secondary);
}

.subtask-edit-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.75rem;
  margin-top: -1px;
  border: 1px solid var(--color-border);
  border-top: none;
  border-radius: 0 0 var(--radius-sm) var(--radius-sm);
  background: var(--color-background-elevated);
}

.subtask-edit-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

/* Add Subtask Form */
.add-subtask-form {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.add-subtask-form .form-control {
  width: 100%;
  font-size: 0.875rem;
}

/* Form Column Layout (für Effort Selector) */
.form-column {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.form-label-block {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--color-text-primary);
  margin: 0;
}

/* Points Mode Selector (for Add Form) */
/* Über der Auswahl beschriftet, nicht daneben: auf 320 px bekommt jede der drei
   Optionen so ein Drittel der vollen Breite, und „Checkliste“ passt ganz hinein. */
.points-mode-selector {
  display: flex;
  gap: 0.5rem;
}

.mode-option-compact {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--spacing-xs) 0.25rem;
  min-height: var(--touch-target-min);
  border: 2px solid var(--color-border);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all var(--transition-base);
  background: var(--color-background);
  flex: 1;
  min-width: 0;
}

.mode-option-compact:hover {
  border-color: var(--color-primary);
  background: var(--color-background-elevated);
}

.mode-option-compact.active {
  border-color: var(--color-primary);
  background: var(--color-primary);
  color: white;
}

.mode-option-compact input[type='radio'] {
  display: none;
}

.mode-option-compact .mode-icon {
  font-size: 1.25rem;
  font-weight: 700;
  margin-bottom: 0.25rem;
}

.mode-option-compact .mode-text {
  font-size: var(--font-sm);
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 100%;
}

/* Subtask Mode Selector (for Existing Subtasks) */
.subtask-mode-selector {
  display: flex;
  gap: var(--spacing-xs);
  margin-left: auto;
}

.mode-btn {
  width: var(--touch-target-min);
  height: var(--touch-target-min);
  min-width: var(--touch-target-min);
  min-height: var(--touch-target-min);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-background);
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all var(--transition-base);
  font-size: var(--font-lg);
  font-weight: 700;
}

.mode-btn:hover {
  border-color: var(--color-primary);
  background: var(--color-background-elevated);
}

.mode-btn.active {
  border-color: var(--color-primary);
  background: var(--color-primary);
  color: white;
}

/* Delete Subtask Button */
.delete-subtask-btn {
  width: var(--touch-target-min);
  height: var(--touch-target-min);
  min-width: var(--touch-target-min);
  min-height: var(--touch-target-min);
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-background);
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all var(--transition-base);
  flex-shrink: 0;
}

.delete-subtask-btn:hover {
  border-color: var(--bs-danger);
  background: var(--bs-danger);
  color: white;
}

.add-subtask-form .btn {
  width: 100%;
}
</style>
