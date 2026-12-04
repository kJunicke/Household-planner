<script setup lang="ts">
/**
 * Mitbringliste in der Gastansicht (CONTEXT.md § Gast, § Mitbringliste). Beim
 * ersten Öffnen wählt der Gast Name und Tier oder tippt auf seinen bisherigen
 * Namen; der Browser merkt es sich. „Wechseln“ fragt jederzeit neu.
 */
import { computed, onMounted, ref } from 'vue'
import { POT_PARTICIPANT_NAME_MAX_LENGTH } from '@/lib/limits'
import { participantNameProblem } from '@/lib/potRules'
import { useBringStore } from '@/stores/bringStore'
import BringView from '@/views/BringView.vue'

/** Dieselben Tiere vergibt die Datenbank an Mitglieder (`add_member_to_bring_list`). */
const ANIMALS = ['🦊', '🐻', '🐸', '🦉', '🐙', '🐝', '🦔', '🐧', '🦄', '🐢']

const props = defineProps<{ listId: string }>()

const store = useBringStore()
store.currentListId = props.listId
// Ein zweiter Gastlink desselben Haushalts: was er öffnet, fehlt noch im Store.
// Bis es nachgeladen ist, gilt die Liste nicht als gelöscht.
const reloading = ref(store.loaded)
onMounted(async () => {
  if (!reloading.value) return
  await store.load()
  reloading.value = false
})

const list = computed(() => store.lists.find((l) => l.list_id === props.listId))
const people = computed(() => store.participantsOf(props.listId))
const guests = computed(() => people.value.filter((p) => !p.isMember))
const me = computed(() => people.value.find((p) => p.isMe))

const switching = ref(false)

const choose = (participantId: string) => {
  store.chooseGuestParticipant(props.listId, participantId)
  switching.value = false
}

// --- Neu dabei ----------------------------------------------------------------
const name = ref('')
const chosenAnimal = ref<string | null>(null)
/** Vorgeschlagen ist das erste Tier, das noch niemand hat. */
const animal = computed(
  () =>
    chosenAnimal.value ??
    ANIMALS.find((a) => !people.value.some((p) => p.symbol === a)) ??
    ANIMALS[0]!,
)
const problem = computed(() =>
  participantNameProblem(
    name.value,
    people.value.map((p) => p.name),
  ),
)
const takenByGuest = computed(
  () =>
    participantNameProblem(
      name.value,
      guests.value.map((p) => p.name),
    ) === 'duplicate',
)

const joining = ref(false)
const join = async () => {
  if (problem.value || joining.value) return
  joining.value = true
  try {
    if (await store.joinAsGuest(props.listId, name.value, animal.value)) {
      name.value = ''
      chosenAnimal.value = null
      switching.value = false
    }
  } finally {
    joining.value = false
  }
}
</script>

<template>
  <div v-if="!store.loaded || (reloading && !list)" class="guest-note">
    <span class="spinner-border spinner-border-sm me-2"></span> Lädt…
  </div>

  <div v-else-if="!list" class="guest-note">
    Die Liste gibt es nicht mehr. Frag nach einem neuen Link.
  </div>

  <div v-else-if="!me || switching" class="join">
    <h2>{{ list.name }}</h2>
    <label class="question" for="join-name">Wie heißt du?</label>
    <input
      id="join-name"
      v-model="name"
      class="name"
      placeholder="Dein Name"
      autocomplete="off"
      :maxlength="POT_PARTICIPANT_NAME_MAX_LENGTH"
      :readonly="joining"
      @keyup.enter="join"
    />
    <p v-if="problem === 'duplicate'" class="taken">
      {{
        takenByGuest
          ? 'Den Namen gibt es schon. Bist du das? Dann tippe unten darauf.'
          : 'So heißt schon jemand auf der Liste. Such dir einen anderen Namen aus.'
      }}
    </p>
    <div class="animals">
      <button
        v-for="a in ANIMALS"
        :key="a"
        type="button"
        :class="{ on: a === animal }"
        @click="chosenAnimal = a"
      >
        {{ a }}
      </button>
    </div>
    <button class="btn btn-primary w-100" :disabled="!!problem || joining" @click="join">
      Mitmachen
    </button>

    <template v-if="guests.length > 0">
      <div class="question">Schon mal hier gewesen?</div>
      <div class="known">
        <button
          v-for="p in guests"
          :key="p.id"
          type="button"
          class="btn btn-secondary"
          @click="choose(p.id)"
        >
          {{ p.symbol }} {{ p.name }}
        </button>
      </div>
    </template>

    <button v-if="me" type="button" class="btn btn-link px-0 mt-3" @click="switching = false">
      Abbrechen
    </button>
  </div>

  <template v-else>
    <button type="button" class="identity" @click="switching = true">
      <span>
        {{ me.symbol }} Du bist <b>{{ me.name }}</b>
      </span>
      <u>Wechseln</u>
    </button>
    <BringView guest />
  </template>
</template>

<style scoped>
.guest-note {
  padding: 48px 24px;
  text-align: center;
}

.join {
  width: min(500px, 100% - 16px);
  margin: 14px auto;
  padding: 16px 14px;
  border: 2px solid var(--pw-line);
  background: var(--pw-paper);
  box-shadow: var(--pw-shadow);
  color: var(--pw-ink);
}
.join h2 {
  font-size: 1.4rem;
  font-weight: 800;
  overflow-wrap: anywhere;
}
.question {
  display: block;
  margin: 20px 0 6px;
  font-weight: 800;
}
.name {
  width: 100%;
  height: 44px;
  padding: 0 10px;
  border: 2px solid var(--pw-line);
  border-radius: 2px;
  background: var(--pw-paper);
  color: var(--pw-ink);
  font-family: inherit;
  font-size: 16px;
}
.taken {
  margin: 4px 0 0;
  color: var(--color-danger);
  font-size: var(--font-sm);
}
.animals {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 6px;
  margin: 12px 0;
}
.animals button {
  min-height: 48px;
  border: 2px solid transparent;
  border-radius: 2px;
  background: none;
  font-size: 1.5rem;
}
.animals button.on {
  border-color: var(--pw-line);
  background: var(--pw-tape);
}
.known {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.known .btn {
  max-width: 100%;
  min-height: 44px;
  overflow-wrap: anywhere;
}

.identity {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 44px;
  padding: 0 16px;
  border: 0;
  border-bottom: 1px solid var(--color-border);
  background: var(--pw-paper);
  color: var(--pw-ink);
  text-align: left;
}
.identity span {
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
