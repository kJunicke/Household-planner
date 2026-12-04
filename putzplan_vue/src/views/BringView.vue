<script setup lang="ts">
/**
 * Mitbringlisten (CONTEXT.md § Mitbringliste): oben, was noch fehlt, darunter,
 * was vollständig zugesagt ist.
 */
import { computed, onUnmounted, ref, watch } from 'vue'
import BringAddBar from '@/components/BringAddBar.vue'
import BringMyShopping from '@/components/BringMyShopping.vue'
import BringThingModal from '@/components/BringThingModal.vue'
import BringThingRow from '@/components/BringThingRow.vue'
import ListEditModal from '@/components/ListEditModal.vue'
import LongSheet from '@/components/LongSheet.vue'
import { FLASH_CLASS, useFlash } from '@/lib/assistant/flash'
import { flashedBringIds } from '@/lib/assistant/followApp'
import { coverage } from '@/lib/bringRules'
import { createBringSections } from '@/lib/bringSections'
import { BRING_LIST_NAME_MAX_LENGTH } from '@/lib/limits'
import { useBringStore } from '@/stores/bringStore'
import { useGuestShareStore } from '@/stores/guestShareStore'
import type { BringList } from '@/types/Bring'

/** `guest`: Gastansicht, nur die geteilte Liste und ohne sie zu verwalten. */
const props = defineProps<{ guest?: boolean }>()

const store = useBringStore()
const guestShareStore = useGuestShareStore()

// --- Sachen -------------------------------------------------------------------
const listId = computed(() => store.currentList?.list_id ?? '')
const shownLists = computed(() =>
  store.lists.filter((l) => !props.guest || l.list_id === listId.value),
)
const rows = computed(() =>
  store.thingsOf(listId.value).map((thing) => {
    const shares = store.sharesOf(thing)
    return { id: thing.thing_id, need: thing.need, thing, shares, ...coverage(thing, shares) }
  }),
)
const completeCount = computed(() => rows.value.filter((r) => r.complete).length)

const sections = createBringSections()
let shownListId: string | null = null
watch(
  rows,
  (now) => {
    if (!store.loaded) return
    if (shownListId === listId.value) return sections.update(now)
    shownListId = listId.value
    sections.open(now)
  },
  { immediate: true },
)
onUnmounted(sections.close)

const flashed = (id: string) => flashedBringIds.value.has(id) && FLASH_CLASS
useFlash(flashedBringIds)

/** Die Sache im offenen Fenster. Verschwindet sie von der Liste, schließt es. */
const opened = ref<{ id: string; note: boolean } | null>(null)
const openedThing = computed(() => rows.value.find((r) => r.id === opened.value?.id)?.thing)
watch(
  () => openedThing.value?.thing_id ?? null,
  (id) => {
    sections.hold(id)
    if (!id) opened.value = null
  },
)

/** Überschriften und Zeilen in einer Reihe: so gleitet eine Zeile in den anderen Abschnitt. */
const entries = computed(() =>
  [
    { title: 'Fehlt noch', rows: rows.value.filter((r) => !sections.isDown(r.id)) },
    { title: 'Vollständig', rows: rows.value.filter((r) => sections.isDown(r.id)) },
  ].flatMap(({ title, rows }) =>
    rows.length > 0
      ? [{ id: title, count: rows.length, row: null }, ...rows.map((row) => ({ id: row.id, row }))]
      : [],
  ),
)

const addThing = (name: string, count: number, iBring: boolean) =>
  store.addThing(listId.value, name, count, iBring)

// --- Listen -------------------------------------------------------------------
const editingList = ref<BringList | null>(null)
const showCreate = ref(false)
const newListName = ref('')
const creating = ref(false)

const openCreate = () => {
  newListName.value = ''
  showCreate.value = true
}
const createList = async () => {
  if (!newListName.value.trim() || creating.value) return
  creating.value = true
  try {
    if (await store.createList(newListName.value)) showCreate.value = false
  } finally {
    creating.value = false
  }
}
const renameList = async (id: string, name: string) => {
  if (await store.renameList(id, name)) editingList.value = null
}
const deleteList = async (id: string) => {
  if (await store.deleteList(id)) editingList.value = null
}
</script>

<template>
  <div class="page-container">
    <div class="container-fluid">
      <LongSheet :has-content="!!store.currentList">
        <template #tabs>
          <div class="list-chip-bar">
            <div class="list-chip-container">
              <button
                v-for="list in shownLists"
                :key="list.list_id"
                :class="['list-chip', list.list_id === listId && 'active', flashed(list.list_id)]"
                @click="store.currentListId = list.list_id"
              >
                <i
                  v-if="!guest && guestShareStore.shareFor('bring_list', list.list_id)"
                  class="bi bi-link-45deg chip-shared"
                  title="Per Gastlink geteilt"
                ></i>
                <span>{{ list.name }}</span>
                <button
                  v-if="!guest"
                  class="chip-edit-btn"
                  :title="`'${list.name}' bearbeiten`"
                  @click.stop="editingList = list"
                >
                  <i class="bi bi-pencil"></i>
                </button>
              </button>
              <button
                v-if="!guest"
                class="list-chip add-chip"
                title="Neue Mitbringliste erstellen"
                @click="openCreate"
              >
                <i class="bi bi-plus-lg"></i>
              </button>
            </div>
          </div>
        </template>

        <BringAddBar :key="listId" :add="addThing" />

        <template v-if="rows.length > 0">
          <div class="progress-label">
            <span>{{ store.currentList?.name }}</span>
            <b>{{ completeCount }}/{{ rows.length }} vollständig</b>
          </div>
          <div class="progress-track">
            <div
              class="progress-fill"
              :style="{ width: `${(completeCount / rows.length) * 100}%` }"
            ></div>
          </div>
        </template>

        <TransitionGroup name="thing" tag="div">
          <template v-for="entry in entries" :key="entry.id">
            <BringThingRow
              v-if="entry.row"
              :class="flashed(entry.id)"
              :name="entry.row.thing.name"
              :note="entry.row.thing.note"
              :need="entry.row.need"
              :total="entry.row.total"
              :complete="entry.row.complete"
              :shares="entry.row.shares"
              @bump="(by) => store.bumpMyCount(entry.row.thing, by)"
              @open="(note) => (opened = { id: entry.row.id, note })"
            />
            <div v-else class="section-heading">
              {{ entry.id }} <span>{{ entry.count }}</span>
            </div>
          </template>
        </TransitionGroup>
      </LongSheet>

      <div v-if="store.loaded && store.lists.length === 0" class="empty-state">
        <i class="bi bi-basket"></i>
        <p>Noch keine Mitbringliste vorhanden</p>
        <button class="btn btn-primary" @click="openCreate">Liste erstellen</button>
      </div>
    </div>
  </div>

  <BringMyShopping v-if="store.currentList" :key="listId" :list-id="listId" />

  <BringThingModal
    v-if="opened && openedThing"
    :thing="openedThing"
    :focus-note="opened.note"
    @close="opened = null"
  />

  <ListEditModal
    v-if="editingList"
    :list="editingList"
    share-kind="bring_list"
    @rename="renameList"
    @delete="deleteList"
    @close="editingList = null"
  />

  <Teleport to="body">
    <div v-if="showCreate" class="modal-overlay" @click.self="showCreate = false">
      <div class="modal-content">
        <div class="modal-header">
          <h5 class="modal-title">Neue Mitbringliste</h5>
          <button class="btn-close" aria-label="Schließen" @click="showCreate = false"></button>
        </div>
        <div class="modal-body">
          <label class="form-label" for="bring-list-name">Name</label>
          <input
            id="bring-list-name"
            v-model="newListName"
            class="form-control"
            placeholder="z.B. Grillen im Garten, Geburtstag…"
            :maxlength="BRING_LIST_NAME_MAX_LENGTH"
            autofocus
            @keyup.enter="createList"
          />
        </div>
        <div class="modal-footer">
          <button class="btn btn-secondary" @click="showCreate = false">Abbrechen</button>
          <button
            class="btn btn-primary"
            :disabled="!newListName.trim() || creating"
            @click="createList"
          >
            <i class="bi bi-plus-lg me-1"></i> Erstellen
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.container-fluid {
  padding-left: 8px;
  padding-right: 8px;
}

/* Das Aussehen der Reiter kommt aus LongSheet, hier steht nur ihre Anordnung. */
.list-chip-container {
  display: flex;
  overflow: auto hidden;
  scrollbar-width: none;
}
.list-chip {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  font-size: 0.875rem;
  white-space: nowrap;
}
.chip-shared {
  margin-right: 2px;
  font-size: 0.8rem;
  opacity: 0.7;
}
.chip-edit-btn {
  display: flex;
  align-items: center;
  border: 0;
  background: none;
}

.progress-label {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
  font-size: var(--font-sm);
}
.progress-label b {
  flex: none;
  font-weight: 700;
}
.progress-track {
  height: 10px;
  border: 2px solid var(--pw-line);
}
.progress-fill {
  height: 100%;
  background: var(--color-success);
}

.section-heading {
  display: flex;
  align-items: end;
  justify-content: space-between;
  min-height: 40px;
  margin-top: 14px;
  padding: 0 2px 3px;
  border-bottom: 3px double var(--pw-line);
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.section-heading span {
  font-size: var(--font-sm);
}
.thing-move {
  transition: transform 0.35s ease;
}
</style>
