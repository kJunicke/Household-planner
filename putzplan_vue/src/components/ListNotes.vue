<script setup lang="ts">
/**
 * Notizen für eine ganze Liste, zum Aufklappen. Gespeichert wird beim Verlassen
 * des Feldes. Je Liste eine Instanz (`:key`), sonst wandert der Entwurf mit.
 */
import { ref, watch } from 'vue'

const props = defineProps<{
  listId: string
  notes: string | null | undefined
  icon: string
  title: string
  placeholder: string
  /** Gäste lesen nur; ohne Notizen sehen sie nichts. */
  readonly?: boolean
  save: (listId: string, notes: string) => unknown
}>()

const open = ref(false)
const draft = ref(props.notes ?? '')
const edited = ref(false)

watch(
  () => props.notes,
  (notes) => {
    // Don't stomp on the user's in-progress edit when a realtime update arrives.
    if (!edited.value) draft.value = notes ?? ''
  },
)

const onBlur = () => {
  // Nur ansehen speichert nichts: inzwischen kann jemand anderes geschrieben haben.
  if (!edited.value) return
  edited.value = false
  if ((props.notes ?? '') !== draft.value.trim()) props.save(props.listId, draft.value)
}
</script>

<template>
  <div v-if="!readonly || draft.trim()" class="notes-block">
    <button class="notes-toggle" @click="open = !open">
      <i class="bi me-1" :class="icon"></i>
      <span class="notes-title">{{ title }}</span>
      <span v-if="!open && draft.trim()" class="notes-preview">
        {{ draft.trim() }}
      </span>
      <i class="bi ms-auto" :class="open ? 'bi-chevron-up' : 'bi-chevron-down'"></i>
    </button>
    <div v-if="open" class="notes-body">
      <textarea
        v-model="draft"
        class="form-control"
        rows="3"
        maxlength="5000"
        :placeholder="placeholder"
        :readonly="readonly"
        @input="edited = true"
        @blur="onBlur"
      ></textarea>
    </div>
  </div>
</template>

<style scoped>
.notes-block {
  background: var(--color-background-elevated);
  border-radius: var(--radius-md);
  margin-bottom: var(--spacing-md);
  overflow: hidden;
}
.notes-toggle {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  padding: var(--spacing-sm) var(--spacing-md);
  background: none;
  border: none;
  color: var(--color-text-secondary);
  font-size: var(--font-sm);
  cursor: pointer;
  text-align: left;
}
.notes-title {
  font-weight: 600;
  flex-shrink: 0;
}
.notes-preview {
  color: var(--color-text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  min-width: 0;
}
.notes-body {
  padding: 0 var(--spacing-md) var(--spacing-md);
}

/* `--color-text-muted` ist unter Pinnwand auf `--pw-free` umgelegt — auf
   Papier nur ~3,3:1 (siehe `pinnwand.css`, Platzhalter-Regel). Derselbe
   Tausch wie dort: `--pw-ink-soft` erreicht ~8,9:1. */
:root[data-design='pinnwand'] .notes-preview {
  color: var(--pw-ink-soft);
}
</style>
