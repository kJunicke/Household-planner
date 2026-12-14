<script setup lang="ts">
/**
 * „Mein Einkauf“: liegt fest unten auf der Mitbringliste und klappt auf zu dem,
 * was man selbst mitbringt, zum Abhaken. Die Häkchen stehen nur hier.
 */
import { computed, ref } from 'vue'
import { myShopping } from '@/lib/bringRules'
import { useBringStore } from '@/stores/bringStore'

const props = defineProps<{ listId: string }>()

const store = useBringStore()
const open = ref(false)

const items = computed(() => myShopping(store.thingsOf(props.listId), store.myShare))
const status = computed(() => {
  if (items.value.length === 0) return 'noch leer'
  const left = items.value.filter((item) => !item.share.got).length
  return left > 0 ? `${left} offen` : 'alles da'
})
</script>

<template>
  <div v-if="open" class="dim" @click="open = false"></div>
  <div class="slider" :class="{ open }">
    <button class="handle" :aria-expanded="open" @click="open = !open">
      <i class="bi bi-basket"></i> Mein Einkauf
      <span class="status">{{ status }}</span>
      <i class="bi bi-chevron-up arrow"></i>
    </button>
    <div class="fold">
      <div class="inside" :inert="!open">
        <button
          v-for="{ thing, share } in items"
          :key="thing.thing_id"
          class="item"
          :class="{ got: share.got }"
          role="checkbox"
          :aria-checked="share.got"
          @click="store.updateMyShare(thing, { got: !share.got })"
        >
          <span class="box"><i v-if="share.got" class="bi bi-check-lg"></i></span>
          <span class="text">
            <span class="name"
              >{{ share.count > 1 ? `${share.count}× ` : '' }}{{ thing.name }}</span
            >
            <small v-if="share.note">{{ share.note }}</small>
            <small v-if="thing.note"><i class="bi bi-chat-left-text"></i> {{ thing.note }}</small>
          </span>
        </button>
        <p class="hint">
          {{
            items.length > 0
              ? 'Die Häkchen siehst nur du.'
              : 'Tippe in der Liste auf „Ich +“, dann steht es hier.'
          }}
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.dim {
  position: fixed;
  inset: 0;
  z-index: 19;
  background: rgba(0, 0, 0, 0.35);
  touch-action: none;
}
/* Sitzt auf der Navigationsleiste (64px, BottomNav). Wo es keine gibt, setzt die
   Ansicht `--bring-slider-bottom`. */
.slider {
  position: fixed;
  right: 0;
  bottom: var(--bring-slider-bottom, 64px);
  left: 0;
  z-index: 20;
  border-top: 2px solid var(--pw-line);
  background: var(--pw-paper);
  color: var(--pw-ink);
}
.handle {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 52px;
  padding: 0 16px;
  border: 0;
  background: var(--pw-tape);
  color: var(--pw-ink);
  font-weight: 800;
}
.open .handle {
  border-bottom: 2px solid var(--pw-line);
}
.status {
  margin-left: auto;
  font-weight: 800;
}
.arrow {
  transition: transform 0.25s;
}
.open .arrow {
  transform: rotate(180deg);
}
.fold {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.25s ease-out;
}
.open .fold {
  grid-template-rows: 1fr;
}
.inside {
  min-height: 0;
  max-height: 50vh;
  padding: 0 16px;
  overflow: auto;
  overscroll-behavior: contain;
}
.item {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-height: 48px;
  padding: 6px 0;
  border: 0;
  border-bottom: 1px solid rgba(36, 31, 26, 0.16);
  background: none;
  color: var(--pw-ink);
  text-align: left;
  touch-action: manipulation;
}
.box {
  display: grid;
  flex: none;
  place-items: center;
  width: 22px;
  height: 22px;
  border: 2px solid var(--pw-line);
}
.text {
  min-width: 0;
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.text small {
  display: block;
  color: var(--pw-ink-soft);
}
.got .name {
  color: var(--pw-ink-soft);
  text-decoration: line-through 2px var(--pw-line);
}
.hint {
  margin: 0;
  padding: 12px 0 16px;
  color: var(--pw-ink-soft);
  font-size: 0.88rem;
}
</style>
