<script setup lang="ts">
/** Eine Sache der Mitbringliste: wie viel zugesagt ist, wer was mitbringt, die Notizen, „Ich +“ und „−“. */
import { computed } from 'vue'

const props = defineProps<{
  name: string
  note: string
  need: number
  total: number
  complete: boolean
  shares: {
    person: { id: string; name: string; symbol: string; color: string; isMe: boolean }
    count: number
    note: string
  }[]
}>()

const emit = defineEmits<{
  bump: [by: number]
  /** Fenster öffnen, mit `note` gleich in der eigenen Notiz. */
  open: [note: boolean]
}>()

const others = computed(() => props.shares.filter((s) => s.count > 0 && !s.person.isMe))
const mine = computed(() => props.shares.find((s) => s.count > 0 && s.person.isMe))
/** Wird nur eins gebraucht, sagt die Zahl nichts. */
const counted = computed(() => props.need > 1 || props.total > 1)
</script>

<template>
  <div class="thing" @click="emit('open', false)">
    <div class="info">
      <div>
        <span class="name">{{ name }}</span>
        <span v-if="counted" class="count" :class="{ complete }">{{ total }} von {{ need }}</span>
      </div>
      <div v-if="note" class="who"><i class="bi bi-chat-left-text"></i> {{ note }}</div>
      <div v-for="share in others" :key="share.person.id" class="who">
        {{ share.person.symbol }}
        <b :style="{ color: share.person.color }">{{ share.person.name }}</b>
        {{ counted ? `${share.count}×` : '' }} {{ share.note }}
      </div>
      <div v-if="mine" class="who mine">
        <span>
          {{ mine.person.symbol }}
          <b :style="{ color: mine.person.color }">Du</b>
          {{ counted ? `${mine.count}×` : '' }}
        </span>
        <button class="my-note" :class="{ filled: mine.note }" @click.stop="emit('open', true)">
          <i class="bi bi-pencil"></i> {{ mine.note || 'Notiz dazu…' }}
        </button>
      </div>
    </div>
    <div class="actions" @click.stop>
      <button
        v-if="mine"
        class="minus"
        aria-label="Eins weniger mitbringen"
        @click="emit('bump', -1)"
      >
        −
      </button>
      <button
        class="plus"
        :class="{ on: mine }"
        aria-label="Eins mehr mitbringen"
        @click="emit('bump', 1)"
      >
        {{ mine ? '+' : 'Ich +' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
/* Die Knöpfe hängen oben: kommt beim ersten Tipp die Zeile „Du“ dazu, bleiben
   sie unter dem Finger stehen. */
.thing {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  padding: 6px 2px;
  border-bottom: 1px solid rgba(36, 31, 26, 0.16);
  background: var(--pw-paper);
  cursor: pointer;
}
.info {
  display: flex;
  flex: 1;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
  min-height: 46px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.name {
  margin-right: 8px;
  font-size: var(--font-base);
}
.count {
  display: inline-block;
  padding: 0 6px;
  border: 1.5px solid var(--pw-line);
  border-radius: 2px;
  background: var(--pw-tape);
  font-size: var(--font-sm);
  font-weight: 800;
  white-space: nowrap;
}
.count.complete {
  padding: 0;
  border-color: transparent;
  background: none;
}
.who {
  color: var(--pw-ink-soft);
  font-size: 0.84rem;
}
.who b {
  font-weight: 700;
}
.mine {
  display: flex;
  align-items: center;
  gap: 8px;
}
.mine > span {
  flex: none;
}
.my-note {
  min-width: 0;
  min-height: 36px;
  padding: 0 4px;
  border: 0;
  border-bottom: 1.5px dashed rgba(36, 31, 26, 0.5);
  background: none;
  color: var(--pw-ink-soft);
  text-align: left;
  overflow-wrap: anywhere;
}
.my-note.filled {
  border-bottom-color: transparent;
  color: var(--pw-ink);
}
.actions {
  display: flex;
  flex: none;
  align-items: center;
  padding-right: 2px;
}
.minus,
.plus {
  height: 44px;
  color: var(--pw-ink);
  font-weight: 800;
  touch-action: manipulation;
  user-select: none;
}
.minus {
  width: 44px;
  border: 0;
  background: none;
  font-size: 1.3rem;
}
.plus {
  width: 62px;
  border: 2px solid var(--pw-line);
  border-radius: 2px;
  background: var(--pw-paper);
  box-shadow: 2px 2px 0 var(--pw-line);
}
.plus.on {
  background: var(--pw-accent);
  color: var(--pw-paper);
  font-size: 1.2rem;
}
.plus:active {
  box-shadow: none;
  transform: translate(2px, 2px);
}
</style>
