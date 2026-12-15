<script setup lang="ts">
/**
 * Inhalt des Abschnitts „Mitglieder“ der Settings-Sidebar: nur Anzeige.
 * Abschnittsrahmen und Überschrift stehen in `SettingsSidebar.vue`.
 */
import { useHouseholdStore } from '../../stores/householdStore'
import { DEFAULT_MEMBER_COLOR } from '../../lib/memberColors'

const householdStore = useHouseholdStore()
</script>

<template>
  <div v-if="householdStore.householdMembers.length > 0" class="members-list">
    <div
      v-for="member in householdStore.householdMembers"
      :key="member.user_id"
      class="member-item"
    >
      <div
        class="member-color"
        :style="{ backgroundColor: member.user_color || DEFAULT_MEMBER_COLOR }"
      />
      <span class="member-name">{{ member.display_name || 'Unbekannt' }}</span>
    </div>
  </div>
  <div v-else class="text-muted">Keine Mitglieder</div>
</template>

<style scoped>
/* Members List */
.members-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-sm);
}

.member-item {
  display: flex;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-sm);
  background: var(--color-background);
  border-radius: var(--radius-md);
}

.member-color {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 2px solid var(--color-border);
  flex-shrink: 0;
}

.member-name {
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--color-text-primary);
}

.text-muted {
  color: var(--color-text-secondary);
  font-size: 0.875rem;
}
</style>
