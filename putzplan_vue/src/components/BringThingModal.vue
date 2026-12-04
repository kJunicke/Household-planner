<script setup lang="ts">
/**
 * Fenster zu einer Sache der Mitbringliste: der eigene Teil, darunter, was für
 * alle gilt. Den Teil der anderen zeigt es nicht. Jede Änderung gilt sofort.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import CountStepper from '@/components/CountStepper.vue'
import { BRING_NOTE_MAX_LENGTH, BRING_THING_NAME_MAX_LENGTH } from '@/lib/limits'
import { useBringStore } from '@/stores/bringStore'
import type { BringThing } from '@/types/Bring'

const props = defineProps<{
  thing: BringThing
  /** Mit dem Cursor in der eigenen Notiz öffnen. */
  focusNote: boolean
}>()
const emit = defineEmits<{ close: [] }>()

const store = useBringStore()
const me = computed(() => store.participantsOf(props.thing.list_id).find((p) => p.isMe))
const mine = computed(() => store.sharesOf(props.thing).find((s) => s.person.isMe))

const myCount = computed({
  get: () => mine.value?.count ?? 0,
  set: (count) => void store.bumpMyCount(props.thing, count - myCount.value),
})
const myNote = computed({
  get: () => mine.value?.note ?? '',
  set: (note) => void store.updateMyShare(props.thing, { note }),
})
const name = computed({
  get: () => props.thing.name,
  set: (name) => {
    if (name) void store.updateThing(props.thing, { name })
  },
})
const need = computed({
  get: () => props.thing.need,
  set: (need) => void store.updateThing(props.thing, { need }),
})
const note = computed({
  get: () => props.thing.note,
  set: (note) => void store.updateThing(props.thing, { note }),
})

const noteField = ref<HTMLInputElement>()
onMounted(() => {
  if (props.focusNote) noteField.value?.focus()
})
// Getipptes gilt erst, wenn das Feld den Fokus verliert, und den nimmt auf iOS
// weder ein Tipp auf „Fertig“ noch das Entfernen des Feldes.
onBeforeUnmount(() => (document.activeElement as HTMLElement | null)?.blur())

const confirmDelete = ref(false)
</script>

<template>
  <Teleport to="body">
    <div class="modal-overlay back" @click.self="emit('close')" @keyup.esc="emit('close')">
      <div class="window" role="dialog" aria-modal="true" :aria-label="thing.name">
        <div class="head">
          <!-- Leer gelassen bleibt der Name, wie er ist: der Platzhalter zeigt es. -->
          <input
            v-model.lazy.trim="name"
            class="title"
            aria-label="Name"
            :placeholder="thing.name"
            :maxlength="BRING_THING_NAME_MAX_LENGTH"
            @keyup.enter="emit('close')"
          />
          <button class="trash" aria-label="Löschen" @click="confirmDelete = true">
            <i class="bi bi-trash3"></i>
          </button>
        </div>

        <div v-if="confirmDelete" class="confirm">
          <span>Wirklich löschen? Auch was andere mitbringen, verschwindet von der Liste.</span>
          <!-- „Abbrechen“ rechts: es liegt unter dem Finger, der gerade den Papierkorb traf. -->
          <div class="pair">
            <button class="btn btn-danger" @click="store.deleteThing(thing)">Löschen</button>
            <button class="btn btn-secondary" @click="confirmDelete = false">Abbrechen</button>
          </div>
        </div>

        <section class="own">
          <div class="pair">
            <b>{{ me?.symbol }} Du bringst mit</b>
            <CountStepper v-model="myCount" :min="0" />
          </div>
          <!-- Immer da: käme es beim ersten „+“ dazu, rutschte der Knopf unter dem Finger weg. -->
          <input
            ref="noteField"
            v-model.lazy.trim="myNote"
            class="form-control"
            placeholder="Notiz dazu, z. B. vegan"
            aria-label="Notiz zu deinem Teil"
            :disabled="myCount === 0"
            :maxlength="BRING_NOTE_MAX_LENGTH"
            @keyup.enter="emit('close')"
          />
        </section>

        <div class="pair">
          <span>Insgesamt gebraucht</span>
          <CountStepper v-model="need" :min="1" />
        </div>
        <input
          v-model.lazy.trim="note"
          class="form-control"
          placeholder="Notiz für alle"
          aria-label="Notiz für alle"
          :maxlength="BRING_NOTE_MAX_LENGTH"
          @keyup.enter="emit('close')"
        />
        <button class="btn btn-primary" @click="emit('close')">Fertig</button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* iOS schiebt den sichtbaren Ausschnitt für die Tastatur nach unten, statt die
   Seite zu verkleinern; das Fenster sitzt deshalb an dessen Unterkante. */
.back {
  top: var(--visual-viewport-top, 0);
  align-items: flex-end;
  padding: 0;
}
.window {
  display: flex;
  flex-direction: column;
  gap: 14px;
  width: min(100%, 500px);
  max-height: 100%;
  padding: 14px 16px calc(20px + env(safe-area-inset-bottom));
  overflow: auto;
  border: 2px solid var(--pw-line);
  border-bottom: 0;
  background: var(--pw-paper);
  color: var(--pw-ink);
  animation: rise 0.25s ease-out;
}
@keyframes rise {
  from {
    transform: translateY(100%);
  }
}
.head,
.pair {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.head {
  border-bottom: 3px double var(--pw-line);
}
.title {
  flex: 1;
  min-width: 0;
  height: 46px;
  border: 0;
  outline: 0;
  background: none;
  color: inherit;
  font-family: inherit;
  font-size: 1.2rem;
  font-weight: 800;
}
.title:focus {
  box-shadow: none;
}
.trash {
  width: 44px;
  height: 44px;
  border: 0;
  background: none;
  color: var(--color-danger);
}
.confirm {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.confirm .btn {
  flex: 1;
}
.own {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-bottom: 14px;
  border-bottom: 1px dashed rgba(36, 31, 26, 0.35);
}
.form-control {
  flex: none;
  min-height: 46px;
  font-size: 16px;
}
.btn {
  flex: none;
  min-height: 48px;
}
</style>
