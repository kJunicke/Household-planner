<script setup lang="ts">
/** Eine Sache zur Mitbringliste hinzufügen: Name, Menge, „Bring ich mit“ oder „Fehlt noch“. */
import { ref } from 'vue'
import CountStepper from '@/components/CountStepper.vue'
import { BRING_THING_NAME_MAX_LENGTH } from '@/lib/limits'

const props = defineProps<{
  /** Liefert, ob es geklappt hat; sonst bleibt die Eingabe stehen. */
  add: (name: string, count: number, iBring: boolean) => Promise<boolean>
}>()

const name = ref('')
const count = ref(1)
const adding = ref(false)

const submit = async (iBring: boolean) => {
  // Ohne die Sperre zählte ein Doppeltipp die Menge zweimal.
  if (adding.value) return
  adding.value = true
  try {
    if (await props.add(name.value.trim(), count.value, iBring)) {
      name.value = ''
      count.value = 1
    }
  } finally {
    adding.value = false
  }
}
</script>

<template>
  <div class="add">
    <div class="add-line">
      <input
        v-model="name"
        class="add-name"
        placeholder="Was brauchen wir noch?"
        aria-label="Was brauchen wir noch?"
        :maxlength="BRING_THING_NAME_MAX_LENGTH"
        :readonly="adding"
      />
      <CountStepper v-if="name.trim()" v-model="count" :min="1" />
    </div>
    <div v-if="name.trim()" class="add-line">
      <button class="btn btn-primary" :disabled="adding" @click="submit(true)">
        Bring ich mit
      </button>
      <button class="btn btn-secondary" :disabled="adding" @click="submit(false)">
        Fehlt noch
      </button>
    </div>
  </div>
</template>

<style scoped>
.add {
  margin-bottom: 14px;
  padding-bottom: 14px;
  border-bottom: 1px dashed rgba(36, 31, 26, 0.35);
}
.add-line {
  display: flex;
  gap: 8px;
}
.add-line + .add-line {
  margin-top: 10px;
}
.add-name {
  flex: 1;
  min-width: 0;
  height: 44px;
  padding: 0 10px;
  border: 2px solid var(--pw-line);
  border-radius: 2px;
  background: var(--pw-paper);
  color: var(--pw-ink);
  font-family: inherit;
  font-size: 16px;
}
.add-line > .btn {
  flex: 1;
  min-height: 44px;
}
</style>
