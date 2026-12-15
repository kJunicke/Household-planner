<script setup lang="ts">
import { ref } from 'vue'
import type { GuestShareKind } from '@/types/GuestShare'
import GuestShareControls from '@/components/GuestShareControls.vue'
import ModalShell from '@/components/ModalShell.vue'

const props = defineProps<{
  list: { list_id: string; name: string }
  /** Listenart für den Gastlink. */
  shareKind: GuestShareKind
}>()

const emit = defineEmits<{
  rename: [listId: string, name: string]
  delete: [listId: string]
  close: []
}>()

const editName = ref(props.list.name)
const showDeleteConfirm = ref(false)

const handleRename = () => {
  if (!editName.value.trim()) return
  emit('rename', props.list.list_id, editName.value.trim())
}

const handleDelete = () => {
  emit('delete', props.list.list_id)
}
</script>

<template>
  <ModalShell
    title="Liste bearbeiten"
    title-tag="h5"
    variant="overlay"
    close-on-self
    @close="emit('close')"
  >
    <div class="form-group">
      <label class="form-label">Name</label>
      <input
        v-model="editName"
        type="text"
        class="form-control"
        maxlength="100"
        @keyup.enter="handleRename"
      />
    </div>

    <GuestShareControls :kind="shareKind" :target-id="list.list_id" :target-name="list.name" />

    <template #footer>
      <button
        v-if="!showDeleteConfirm"
        class="btn btn-outline-danger me-auto"
        @click="showDeleteConfirm = true"
      >
        <i class="bi bi-trash me-1"></i> Löschen
      </button>

      <div v-if="showDeleteConfirm" class="delete-confirm me-auto">
        <span class="text-danger me-2">Liste wirklich löschen?</span>
        <button class="btn btn-sm btn-danger me-1" @click="handleDelete">Ja, löschen</button>
        <button class="btn btn-sm btn-secondary" @click="showDeleteConfirm = false">
          Abbrechen
        </button>
      </div>

      <button class="btn btn-secondary" @click="emit('close')">Abbrechen</button>
      <button
        class="btn btn-primary"
        @click="handleRename"
        :disabled="!editName.trim() || editName.trim() === list.name"
      >
        <i class="bi bi-check-lg me-1"></i> Speichern
      </button>
    </template>
  </ModalShell>
</template>

<style scoped>
.delete-confirm {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}
</style>
