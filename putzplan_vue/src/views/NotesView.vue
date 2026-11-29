<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useNotesStore } from '@/stores/notesStore'
import { useHouseholdStore } from '@/stores/householdStore'
import type { Note } from '@/types/Note'
import { NOTE_CONTENT_MAX_LENGTH } from '@/lib/limits'
import { flashedNoteIds } from '@/lib/assistant/followApp'
import { FLASH_CLASS, useFlash } from '@/lib/assistant/flash'

const notesStore = useNotesStore()
const householdStore = useHouseholdStore()

const newNoteContent = ref('')
const editingNote = ref<Note | null>(null)
const editContent = ref('')
const showDeleteModal = ref(false)
const noteToDelete = ref<Note | null>(null)

const handleCreateNote = async () => {
  if (!newNoteContent.value.trim()) return

  await notesStore.createNote(newNoteContent.value)
  newNoteContent.value = ''
}

const editField = ref<HTMLTextAreaElement | null>(null)
// Als Funktion: ein `ref="…"` in `v-for` sammelte ein Feld aller Zeilen.
const setEditField = (el: unknown) => {
  editField.value = el instanceof HTMLTextAreaElement ? el : null
}
/** Höhe der Notizkarte vor dem Bearbeiten — so groß bleibt sie im Bearbeiten. */
let cardHeightBefore = 0

/**
 * Das Feld nimmt so viel Höhe, dass die Karte so groß bleibt wie eben, und
 * wächst mit dem Text — nie ein Feld, in dem man scrollen muss.
 */
const fitEditField = () => {
  const field = editField.value
  const card = field?.closest<HTMLElement>('.note-item')
  if (!field || !card) return
  field.style.height = 'auto'
  const borders = field.offsetHeight - field.clientHeight
  const rest = card.offsetHeight - field.offsetHeight
  field.style.height = `${Math.max(field.scrollHeight + borders, cardHeightBefore - rest)}px`
}

const startEditing = async (note: Note, event: MouseEvent) => {
  const card = (event.currentTarget as HTMLElement | null)?.closest<HTMLElement>('.note-item')
  cardHeightBefore = card?.offsetHeight ?? 0
  editingNote.value = note
  editContent.value = note.content
  await nextTick()
  fitEditField()
  editField.value?.focus()
}

const cancelEditing = () => {
  editingNote.value = null
  editContent.value = ''
}

const saveEdit = async () => {
  if (!editingNote.value) return

  const success = await notesStore.updateNote(editingNote.value.note_id, editContent.value)
  if (success) {
    cancelEditing()
  }
}

const openDeleteModal = (note: Note) => {
  noteToDelete.value = note
  showDeleteModal.value = true
}

const closeDeleteModal = () => {
  showDeleteModal.value = false
  noteToDelete.value = null
}

const confirmDelete = async () => {
  if (!noteToDelete.value) return

  await notesStore.deleteNote(noteToDelete.value.note_id)
  closeDeleteModal()
}

const getMemberName = (userId: string) => {
  const member = householdStore.householdMembers.find((m) => m.user_id === userId)
  return member?.display_name || 'Unbekannt'
}

const formatDate = (dateString: string) => {
  const date = new Date(dateString)
  return date.toLocaleDateString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

// Beim Schließen des Chats leuchten die Notizen auf, die er geändert hat.
useFlash(flashedNoteIds)

onMounted(async () => {
  await notesStore.loadNotes()
  notesStore.subscribeToNotes()
})

onUnmounted(() => {
  notesStore.unsubscribeFromNotes()
})
</script>

<template>
  <div class="page-container">
    <div class="container-fluid">
      <h2 class="page-title"><i class="bi bi-sticky"></i> Notizen</h2>

      <!-- Create Note Form.
           Bewusste Ausnahme zum FAB/Modal-Pattern der übrigen App: Notizen
           sollen mit minimaler Reibung (ein Tap ins Feld) erfassbar sein,
           daher ein persistentes Inline-Formular statt FAB + Modal. -->
      <div class="note-create-section mb-4">
        <div class="input-group">
          <textarea
            v-model="newNoteContent"
            :maxlength="NOTE_CONTENT_MAX_LENGTH"
            class="form-control"
            placeholder="Neue Notiz schreiben..."
            rows="2"
            @keydown.ctrl.enter="handleCreateNote"
            :disabled="notesStore.isLoading"
          ></textarea>
        </div>
        <button
          class="btn btn-primary mt-2"
          @click="handleCreateNote"
          :disabled="!newNoteContent.trim() || notesStore.isLoading"
        >
          <i class="bi bi-plus-lg"></i> Notiz erstellen
        </button>
      </div>

      <!-- Loading State -->
      <div v-if="notesStore.isLoading && notesStore.notes.length === 0" class="skeleton-loading">
        <div class="skeleton-card" style="height: 100px"></div>
        <div class="skeleton-card" style="height: 100px"></div>
      </div>

      <!-- Empty State -->
      <div v-else-if="notesStore.sortedNotes.length === 0" class="empty-state">
        <i class="bi bi-sticky"></i>
        <p>Noch keine Notizen vorhanden</p>
      </div>

      <!-- Notes List -->
      <div v-else class="notes-list">
        <div
          v-for="note in notesStore.sortedNotes"
          :key="note.note_id"
          class="note-item"
          :class="flashedNoteIds.has(note.note_id) && FLASH_CLASS"
        >
          <!-- View Mode -->
          <template v-if="editingNote?.note_id !== note.note_id">
            <div class="note-content">
              <p class="note-text">{{ note.content }}</p>
              <div class="note-meta">
                <span class="note-author">
                  <i class="bi bi-person-fill"></i>
                  {{ getMemberName(note.created_by) }}
                </span>
                <span class="note-date">
                  <i class="bi bi-clock"></i>
                  {{ formatDate(note.created_at) }}
                </span>
                <span v-if="note.updated_at !== note.created_at" class="note-edited">
                  (bearbeitet)
                </span>
              </div>
            </div>
            <div class="note-actions">
              <button
                class="btn btn-sm btn-outline-secondary"
                @click="startEditing(note, $event)"
                title="Bearbeiten"
              >
                <i class="bi bi-pencil"></i>
              </button>
              <button
                class="btn btn-sm btn-delete-ghost"
                @click="openDeleteModal(note)"
                title="Löschen"
              >
                <i class="bi bi-trash"></i>
              </button>
            </div>
          </template>

          <!-- Edit Mode -->
          <template v-else>
            <div class="note-edit">
              <textarea
                :ref="setEditField"
                v-model="editContent"
                class="form-control note-edit-field"
                rows="3"
                :maxlength="NOTE_CONTENT_MAX_LENGTH"
                @input="fitEditField"
              ></textarea>
              <div class="edit-actions mt-2">
                <button class="btn btn-sm btn-secondary" @click="cancelEditing">Abbrechen</button>
                <button
                  class="btn btn-sm btn-primary"
                  @click="saveEdit"
                  :disabled="!editContent.trim()"
                >
                  Speichern
                </button>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>

    <!-- Delete Confirmation Modal -->
    <Teleport to="body">
      <div v-if="showDeleteModal" class="modal-overlay" @click="closeDeleteModal">
        <div class="modal-content" @click.stop>
          <div class="modal-header">
            <h3 class="modal-title">Notiz löschen</h3>
            <button @click="closeDeleteModal" class="btn-close" aria-label="Schließen"></button>
          </div>
          <div class="modal-body">
            <p>Möchtest du diese Notiz wirklich löschen?</p>
            <p class="text-muted note-preview">
              "{{ noteToDelete?.content?.substring(0, 100)
              }}{{ (noteToDelete?.content?.length || 0) > 100 ? '...' : '' }}"
            </p>
          </div>
          <div class="modal-footer">
            <button @click="closeDeleteModal" class="btn btn-secondary">Abbrechen</button>
            <button @click="confirmDelete" class="btn btn-danger">
              <i class="bi bi-trash"></i> Löschen
            </button>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.note-create-section {
  background: var(--color-background-elevated);
  border-radius: var(--radius-lg);
  padding: var(--spacing-lg);
  box-shadow: var(--shadow-sm);
}

.notes-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacing-md);
}

.note-item {
  display: flex;
  justify-content: space-between;
  gap: var(--spacing-md);
  padding: var(--spacing-md);
  background: var(--color-background-elevated);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border);
  transition: all 0.2s;
}

.note-item:hover {
  border-color: var(--color-primary);
  box-shadow: var(--shadow-sm);
}

.note-content {
  flex: 1;
  min-width: 0;
}

.note-text {
  margin: 0 0 var(--spacing-sm) 0;
  white-space: pre-wrap;
  word-break: break-word;
}

.note-meta {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacing-sm);
  font-size: 0.8125rem;
  color: var(--color-text-secondary);
}

.note-author,
.note-date {
  display: flex;
  align-items: center;
  gap: 0.25rem;
}

.note-author i,
.note-date i {
  font-size: 0.75rem;
}

.note-edited {
  font-style: italic;
}

.note-actions {
  display: flex;
  /* Nicht kleiner: die 48px-Treffflächen der Knöpfe (unten) sind breiter als die
     Knöpfe; der Abstand muss den Überstand beider Nachbarn aufnehmen, sonst
     überlappen sie. */
  gap: var(--spacing-sm);
  align-items: flex-start;
}

.note-actions .btn {
  position: relative;
}

/* Sichtbar bleiben die Knöpfe klein (`btn-sm`); die Trefferfläche wächst per
   Pseudo-Element auf 48px. */
.note-actions .btn::after {
  content: '';
  position: absolute;
  top: 50%;
  left: 50%;
  width: var(--touch-target-min, 48px);
  height: var(--touch-target-min, 48px);
  transform: translate(-50%, -50%);
}

.note-edit {
  flex: 1;
}

/* Die Höhe setzt `fitEditField`; von Hand ziehen bräuchte es nicht. */
.note-edit-field {
  resize: none;
  overflow: hidden;
}

.edit-actions {
  display: flex;
  gap: var(--spacing-sm);
  justify-content: flex-end;
}

.note-preview {
  font-style: italic;
  border-left: 3px solid var(--color-border);
  padding-left: var(--spacing-sm);
}

/* Mobile Optimization */
@media (max-width: 480px) {
  .note-item {
    flex-direction: column;
  }

  .note-actions {
    justify-content: flex-end;
  }
}
</style>
