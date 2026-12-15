<script setup lang="ts">
import ModalShell from './ModalShell.vue'

/**
 * Bestätigung vor dem Abmelden, solange Änderungen noch nicht beim Server sind.
 *
 * Verloren gehen sie nicht — die Warteschlange bleibt unter Konto und Haushalt
 * auf dem Gerät liegen. Gesendet werden sie aber erst, wenn sich hier wieder
 * dasselbe Konto anmeldet; wer das Gerät weitergibt, soll das vorher wissen.
 */
defineProps<{
  /** Ungesendete Änderungen aus Einkauf, Packliste und To-do, Stand beim Öffnen. */
  pendingCount: number
}>()

const emit = defineEmits<{
  close: []
  confirm: []
}>()
</script>

<template>
  <ModalShell
    title="Abmelden?"
    title-tag="h3"
    variant="backdrop"
    backdrop-class="logout-confirm"
    @close="emit('close')"
  >
    <p class="logout-text">
      <template v-if="pendingCount === 1">
        1 Änderung ist noch nicht gesendet. Sie wird nachgereicht,
      </template>
      <template v-else>
        {{ pendingCount }} Änderungen sind noch nicht gesendet. Sie werden nachgereicht,
      </template>
      sobald du dich auf diesem Gerät wieder mit diesem Konto anmeldest.
    </p>

    <template #footer>
      <button type="button" class="btn btn-secondary" @click="emit('close')">Abbrechen</button>
      <button type="button" class="btn btn-danger" @click="emit('confirm')">Abmelden</button>
    </template>
  </ModalShell>
</template>

<style>
/* Über der Settings-Sidebar (z-index 1050), aus der das Modal geöffnet wird.
   Ungescoped, weil der Hintergrund in ModalShell liegt; `.modal-backdrop.logout-confirm`
   hat dieselbe Spezifität wie vorher die gescopte Regel. */
.modal-backdrop.logout-confirm {
  z-index: 1060;
}
</style>

<style scoped>
.logout-text {
  margin: 0;
  color: var(--color-text-primary);
  line-height: 1.45;
}
</style>
