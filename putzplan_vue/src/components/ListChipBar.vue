<script setup lang="ts">
/**
 * Chip-Leiste zum Listenwechsel über einer Liste: ein Reiter je Liste mit Stift
 * zum Bearbeiten, dahinter das Plus für eine neue Liste.
 *
 * Wort für Wort aus `ShoppingView.vue` und `ChecklistView.vue` herausgelöst
 * (Markup und Styles waren in beiden gleich). Die Komponente entscheidet
 * nichts: sie meldet Wahl, Bearbeiten und Anlegen per Event.
 *
 * Das Pinnwand-Aussehen der Reiter kommt weiterhin aus `LongSheet.vue`
 * (`:deep(.list-chip)` & Co.) — die Leiste sitzt in dessen `#tabs`-Slot, also
 * innerhalb von `.long-sheet`, und die Regeln dort greifen unverändert.
 *
 * Die Mitbringliste (`BringView.vue`) hat dasselbe Markup, aber eigene, knappere
 * Styles (kein Abstand zwischen den Teilen eines Reiters, Browser-Polster am
 * Stift); sie benutzt diese Komponente deshalb nicht.
 */
import type { GuestShareKind } from '@/types/GuestShare'
import { useGuestShareStore } from '@/stores/guestShareStore'

interface ChipList {
  list_id: string
  name: string
}

defineProps<{
  lists: readonly ChipList[]
  currentListId: string | null
  /** Listenart für das Gastlink-Zeichen am Reiter. */
  shareKind: GuestShareKind
  /** Klasse zum Aufleuchten nach dem Assistenten, sonst `false`. */
  flashClass: (listId: string) => string | false
  /** Tooltip des Plus-Reiters. */
  createTitle: string
  /** Gastansicht: weder Bearbeiten noch Anlegen. */
  guest?: boolean
}>()

const emit = defineEmits<{
  select: [listId: string]
  edit: [list: ChipList]
  create: []
}>()

const guestShareStore = useGuestShareStore()
</script>

<template>
  <div class="list-chip-bar">
    <div class="list-chip-container">
      <button
        v-for="list in lists"
        :key="list.list_id"
        :class="['list-chip', currentListId === list.list_id && 'active', flashClass(list.list_id)]"
        @click="emit('select', list.list_id)"
      >
        <i
          v-if="!guest && guestShareStore.shareFor(shareKind, list.list_id)"
          class="bi bi-link-45deg chip-shared"
          title="Per Gastlink geteilt"
        ></i>
        <span>{{ list.name }}</span>
        <button
          v-if="!guest"
          class="chip-edit-btn"
          @click.stop="emit('edit', list)"
          :title="`'${list.name}' bearbeiten`"
        >
          <i class="bi bi-pencil"></i>
        </button>
      </button>
      <button v-if="!guest" class="list-chip add-chip" @click="emit('create')" :title="createTitle">
        <i class="bi bi-plus-lg"></i>
      </button>
    </div>
  </div>
</template>

<style scoped>
/* `margin-bottom` steht hier statt als Bootstraps `.mb-3` im Template: `.mb-3`
   ist bei Bootstrap `!important` und liesse sich vom Pinnwand-Aussehen
   (LongSheet) nicht mehr auf -6px ziehen. Der Wert ist identisch mit `.mb-3`
   (1rem). */
.list-chip-bar {
  background: var(--color-background-elevated);
  border-radius: var(--radius-lg);
  padding: var(--spacing-sm);
  margin-bottom: 1rem;
}
.list-chip-container {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  overflow-y: hidden;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
  padding: 2px;
}
.list-chip-container::-webkit-scrollbar {
  display: none;
}
.list-chip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 12px;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: 16px;
  color: var(--color-text-secondary);
  font-size: 0.875rem;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.2s ease;
  flex-shrink: 0;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
}
.list-chip:hover {
  border-color: var(--color-primary);
  color: var(--color-text-primary);
}
.list-chip.active {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: white;
  font-weight: 600;
}
.list-chip.add-chip {
  color: var(--color-text-secondary);
  padding: 6px 12px;
}
.list-chip.add-chip:hover {
  background: var(--color-primary);
  border-color: var(--color-primary);
  color: white;
}
.chip-edit-btn {
  background: none;
  border: none;
  padding: 0;
  margin-left: 2px;
  cursor: pointer;
  color: inherit;
  opacity: 0.6;
  font-size: 0.75rem;
  line-height: 1;
  display: flex;
  align-items: center;
}
.chip-edit-btn:hover {
  opacity: 1;
}
.chip-shared {
  margin-right: 2px;
  font-size: 0.8rem;
  opacity: 0.7;
}
</style>
