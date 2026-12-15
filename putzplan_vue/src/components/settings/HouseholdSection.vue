<script setup lang="ts">
/**
 * Inhalt des Abschnitts „Haushalt“ der Settings-Sidebar: Name (umbenennbar)
 * und Einladungs-Code.
 *
 * Nur Darstellung. Der Zustand liegt in `SettingsSidebar.vue`, weil die
 * Sidebar beim Schließen ihren Inhalt aushängt (`v-if` am `<aside>`), eine
 * laufende Speicherung aber danach noch zurückschreibt.
 */
import { useHouseholdStore } from '../../stores/householdStore'
import { HOUSEHOLD_NAME_MAX_LENGTH } from '@/lib/limits'

defineProps<{
  editing: boolean
  nameValid: boolean
  saving: boolean
  codeCopied: boolean
}>()

const nameInput = defineModel<string>('nameInput', { required: true })

defineEmits<{
  startEdit: []
  cancelEdit: []
  save: []
  copyCode: []
}>()

const householdStore = useHouseholdStore()
</script>

<template>
  <div class="info-item">
    <span class="info-label">Name:</span>
    <span v-if="!editing" class="info-value-row">
      <span class="info-value">{{ householdStore.currentHousehold?.name }}</span>
      <button
        class="rename-btn"
        @click="$emit('startEdit')"
        title="Haushalt umbenennen"
        aria-label="Haushalt umbenennen"
      >
        <i class="bi bi-pencil"></i>
      </button>
    </span>
    <div v-else class="household-name-edit">
      <input
        v-model="nameInput"
        :maxlength="HOUSEHOLD_NAME_MAX_LENGTH"
        type="text"
        class="form-control"
        placeholder="Name des Haushalts"
        @keyup.enter="$emit('save')"
        @keyup.escape="$emit('cancelEdit')"
      />
      <p v-if="!nameValid" class="household-name-error">Der Name darf nicht leer sein</p>
      <div class="d-flex gap-2">
        <button
          @click="$emit('save')"
          class="btn btn-primary btn-sm flex-1"
          :disabled="!nameValid || saving"
        >
          <i class="bi bi-check-lg"></i> Speichern
        </button>
        <button @click="$emit('cancelEdit')" class="btn btn-secondary btn-sm flex-1">
          <i class="bi bi-x-lg"></i> Abbrechen
        </button>
      </div>
    </div>
  </div>
  <div class="info-item">
    <span class="info-label">Einladungs-Code:</span>
    <span class="info-value-row">
      <span class="info-value mono">{{ householdStore.currentHousehold?.invite_code }}</span>
      <button
        class="copy-btn"
        @click="$emit('copyCode')"
        :title="codeCopied ? 'Kopiert!' : 'Code kopieren'"
      >
        <i :class="codeCopied ? 'bi bi-check-lg' : 'bi bi-clipboard'"></i>
      </button>
    </span>
  </div>
</template>

<style scoped>
/* Info Items */
.info-item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: var(--spacing-sm) 0;
  border-bottom: 1px solid var(--color-border);
}

.info-item:last-child {
  border-bottom: none;
}

.info-label {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--color-text-secondary);
}

.info-value {
  font-size: 0.9375rem;
  color: var(--color-text-primary);
  font-weight: 500;
}

.info-value.mono {
  font-family: 'Courier New', monospace;
  letter-spacing: 0.05em;
}

.info-value-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

/* Kleiner Symbolknopf neben einem Wert: Code kopieren, Haushalt umbenennen. */
.copy-btn,
.rename-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex-shrink: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: all var(--transition-base);
}

.copy-btn:hover,
.rename-btn:hover {
  border-color: var(--color-primary);
  color: var(--color-primary);
  background: var(--color-background);
}

.household-name-edit {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.household-name-error {
  margin: 0;
  font-size: 0.75rem;
  color: var(--color-danger);
}

.flex-1 {
  flex: 1;
}
</style>
