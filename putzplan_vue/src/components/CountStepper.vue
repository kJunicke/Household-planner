<script setup lang="ts">
/** − Zahl + : die Zahl lässt sich auch eintippen. */
import { BRING_COUNT_MAX } from '@/lib/limits'

const props = defineProps<{ min: number }>()
const count = defineModel<number>({ required: true })

const onTyped = (event: Event) => {
  const input = event.target as HTMLInputElement
  const typed = Math.round(Number(input.value)) || 0
  const next = Math.min(BRING_COUNT_MAX, Math.max(props.min, typed))
  count.value = next
  // Bleibt der Wert derselbe, zeichnet Vue das Feld nicht neu.
  input.value = String(next)
}
</script>

<template>
  <span class="stepper">
    <button type="button" aria-label="Weniger" :disabled="count <= min" @click="count--">−</button>
    <input
      type="number"
      inputmode="numeric"
      aria-label="Menge"
      :value="count"
      :min="min"
      :max="BRING_COUNT_MAX"
      @focus="($event.target as HTMLInputElement).select()"
      @change="onTyped"
    />
    <button type="button" aria-label="Mehr" :disabled="count >= BRING_COUNT_MAX" @click="count++">
      +
    </button>
  </span>
</template>

<style scoped>
.stepper {
  display: inline-flex;
  flex: none;
  align-items: center;
  gap: 4px;
}
button,
input {
  height: 44px;
  border: 2px solid var(--pw-line);
  border-radius: 2px;
  color: var(--pw-ink);
}
button {
  width: 44px;
  background: var(--pw-paper);
  font-size: 1.2rem;
  font-weight: 700;
  touch-action: manipulation;
}
button:active {
  background: var(--pw-tape);
}
button:disabled {
  opacity: 0.35;
}
input {
  width: 48px;
  padding: 0;
  background: var(--pw-tape);
  font-family: inherit;
  font-size: 16px;
  font-weight: 800;
  text-align: center;
  appearance: textfield;
}
input::-webkit-inner-spin-button {
  display: none;
}
</style>
