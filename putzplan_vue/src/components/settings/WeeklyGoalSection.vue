<script setup lang="ts">
/**
 * Inhalt des Abschnitts „Wochenziel“ der Settings-Sidebar: Punkte pro Woche,
 * Wochenstart, Speichern-Knopf.
 *
 * Nur Darstellung. Formularzustand, Prüfung und das Bestätigungs-Modal liegen
 * in `SettingsSidebar.vue`: das Modal hängt dort außerhalb des `<aside>`.
 */
import { useHouseholdStore } from '../../stores/householdStore'
import { MIN_WEEKLY_GOAL_POINTS, MAX_WEEKLY_GOAL_POINTS } from '../../stores/householdStore'
import { WEEK_DAY_LABELS } from '../../lib/weekWindow'

defineProps<{
  error: string | null
  canSave: boolean
}>()

const goal = defineModel<number | null>('goal', { required: true })
const weekStart = defineModel<number>('weekStart', { required: true })

defineEmits<{
  save: []
}>()

const householdStore = useHouseholdStore()

const weekDayOptions = WEEK_DAY_LABELS.map((label, value) => ({ value, label }))
</script>

<template>
  <div class="goal-field">
    <label for="weekly-goal-points" class="goal-label">Punkte pro Woche</label>
    <input
      id="weekly-goal-points"
      v-model.number="goal"
      type="number"
      inputmode="numeric"
      class="form-control goal-input"
      :min="MIN_WEEKLY_GOAL_POINTS"
      :max="MAX_WEEKLY_GOAL_POINTS"
      step="1"
    />
    <p v-if="error" class="goal-error">{{ error }}</p>
    <p v-else class="goal-hint">
      Aktuell {{ householdStore.weeklyTotalPoints }} von
      {{ householdStore.weeklyGoalPoints }} Punkten in dieser Woche.
    </p>
  </div>

  <div class="goal-field">
    <label for="week-start-day" class="goal-label">Woche beginnt am</label>
    <select id="week-start-day" v-model.number="weekStart" class="form-select goal-input">
      <option v-for="day in weekDayOptions" :key="day.value" :value="day.value">
        {{ day.label }}
      </option>
    </select>
    <p class="goal-hint">Ein neuer Wochenstart greift erst ab der nächsten Woche.</p>
  </div>

  <button
    type="button"
    class="btn btn-primary w-100 goal-save"
    :disabled="!canSave"
    @click="$emit('save')"
  >
    <i class="bi bi-check-lg"></i> Wochenziel speichern
  </button>
</template>

<style scoped>
/* Wochenziel */
.goal-field {
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  margin-bottom: var(--spacing-md);
}

.goal-label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--color-text-primary);
  margin: 0;
}

.goal-input {
  min-height: var(--touch-target-min);
}

.goal-hint,
.goal-error {
  margin: 0;
  font-size: 0.75rem;
  color: var(--color-text-secondary);
}

.goal-error {
  color: var(--color-danger);
}

.goal-save {
  min-height: var(--touch-target-min);
}
</style>
