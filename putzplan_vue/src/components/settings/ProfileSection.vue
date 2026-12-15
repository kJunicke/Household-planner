<script setup lang="ts">
/**
 * Inhalt des Abschnitts „Dein Profil“ der Settings-Sidebar: Anzeige von Name,
 * Farbe und Mail, im Bearbeiten-Modus Name und Farbwahl.
 *
 * Nur Darstellung. Der Bearbeiten-Zustand liegt in `SettingsSidebar.vue`: er
 * überlebt dort das Schließen der Sidebar, die ihren Inhalt aushängt.
 */
import { computed } from 'vue'
import { useAuthStore } from '../../stores/authStore'
import { useHouseholdStore } from '../../stores/householdStore'
import { MEMBER_COLORS, DEFAULT_MEMBER_COLOR } from '../../lib/memberColors'
import { DISPLAY_NAME_MAX_LENGTH } from '@/lib/limits'

defineProps<{
  editing: boolean
}>()

const displayName = defineModel<string>('displayName', { required: true })
const userColor = defineModel<string>('userColor', { required: true })

defineEmits<{
  startEdit: []
  save: []
  cancel: []
}>()

const authStore = useAuthStore()
const householdStore = useHouseholdStore()

const predefinedColors = MEMBER_COLORS

const currentMemberName = computed(() => {
  return householdStore.getCurrentMemberDisplayName()
})

const currentMemberColor = computed(() => {
  const member = householdStore.householdMembers.find((m) => m.user_id === authStore.user?.id)
  return member?.user_color || DEFAULT_MEMBER_COLOR
})
</script>

<template>
  <div v-if="!editing" class="profile-view">
    <div class="profile-info">
      <div class="profile-color-large" :style="{ backgroundColor: currentMemberColor }" />
      <div class="profile-details">
        <div class="profile-name">{{ currentMemberName }}</div>
        <div class="profile-email">{{ authStore.user?.email }}</div>
      </div>
    </div>
    <button @click="$emit('startEdit')" class="btn btn-outline-primary btn-sm w-100">
      <i class="bi bi-pencil"></i> Profil bearbeiten
    </button>
  </div>

  <div v-else class="profile-edit">
    <input
      v-model="displayName"
      :maxlength="DISPLAY_NAME_MAX_LENGTH"
      type="text"
      class="form-control mb-3"
      placeholder="Dein Name"
      @keyup.enter="$emit('save')"
      @keyup.escape="$emit('cancel')"
    />

    <div class="color-picker-section mb-3">
      <label class="color-label">Deine Farbe:</label>
      <div class="color-grid">
        <button
          v-for="color in predefinedColors"
          :key="color"
          type="button"
          class="color-option"
          :class="{ selected: userColor === color }"
          :style="{ backgroundColor: color }"
          @click="userColor = color"
          :title="color"
        />
      </div>
    </div>

    <div class="d-flex gap-2">
      <button @click="$emit('save')" class="btn btn-primary btn-sm flex-1">
        <i class="bi bi-check-lg"></i> Speichern
      </button>
      <button @click="$emit('cancel')" class="btn btn-secondary btn-sm flex-1">
        <i class="bi bi-x-lg"></i> Abbrechen
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Profile View */
.profile-view {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}

.profile-info {
  display: flex;
  align-items: center;
  gap: var(--spacing-md);
  padding: var(--spacing-md);
  background: var(--color-background);
  border-radius: var(--radius-md);
}

.profile-color-large {
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 3px solid var(--color-border);
  flex-shrink: 0;
}

.profile-details {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.profile-name {
  font-size: 1rem;
  font-weight: 600;
  color: var(--color-text-primary);
}

.profile-email {
  font-size: 0.8125rem;
  color: var(--color-text-secondary);
}

/* Profile Edit */
.profile-edit {
  display: flex;
  flex-direction: column;
}

.color-picker-section {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.color-label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--color-text-primary);
  margin: 0;
}

.color-grid {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: var(--spacing-sm);
}

.color-option {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 2px solid var(--color-border);
  cursor: pointer;
  transition: all 0.2s ease;
  padding: 0;
}

.color-option:hover {
  transform: scale(1.1);
  border-color: var(--color-text-primary);
}

.color-option.selected {
  border: 3px solid var(--color-text-primary);
  box-shadow:
    0 0 0 2px var(--color-background-elevated),
    0 0 0 4px var(--color-primary);
  transform: scale(1.1);
}

.flex-1 {
  flex: 1;
}
</style>
