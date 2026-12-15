<script setup lang="ts">
/**
 * Gerüst der Modals: Teleport an `body`, Hintergrund, Karte mit Kopf (Titel
 * und ×), Inhalt und Fuß. Das Aussehen steht in `assets/utilities.css`
 * (`.modal-backdrop` … `.modal-footer`), dieses Gerüst hat bewusst keinen
 * eigenen Style.
 *
 * Achtung beim Umstellen eines Modals: die Hüllen-Elemente liegen hier, nicht
 * mehr im Modal, und tragen deshalb nicht dessen Scope-Attribut. Eine
 * `scoped`-Regel des Modals, die eine Hülle selbst trifft (`.modal-footer`,
 * `.expense-modal` …), greift danach nicht mehr — sie muss ungescoped mit
 * gleicher Spezifität geschrieben werden. Was in den Slots steht, behält den
 * Scope des Modals.
 */
const props = defineProps<{
  /** Text des Titels; der Slot `title` ersetzt ihn, wenn er mehr als Text braucht. */
  title?: string
  /**
   * Überschrift-Ebene des Titels. `.modal-title` setzt nur den Rand, die
   * Schriftgröße kommt vom Tag: die Aufgaben-Modals haben `h3`, die Listen-
   * und Kassen-Modals `h5`.
   */
  titleTag: 'h3' | 'h5'
  /** Klasse des Hintergrunds; beide sehen gleich aus (utilities.css). */
  variant: 'backdrop' | 'overlay'
  /**
   * Schließt nur bei einem Klick direkt auf den Hintergrund (`@click.self`),
   * sonst bei jedem Klick, der dort ankommt (`@click`).
   */
  closeOnSelf?: boolean
  /** Zusätzliche Klasse am Hintergrund, z. B. für einen höheren z-index. */
  backdropClass?: string
  /** Zusätzliche Klasse an `.modal-content`, z. B. für eine andere Breite. */
  contentClass?: string
}>()

const emit = defineEmits<{
  /** Klick auf den Hintergrund oder auf das ×. */
  close: []
}>()

// Dieselbe Prüfung wie Vues Modifier `.self`.
const onBackdropClick = (event: MouseEvent) => {
  if (props.closeOnSelf && event.target !== event.currentTarget) return
  emit('close')
}
</script>

<template>
  <Teleport to="body">
    <div
      :class="[variant === 'backdrop' ? 'modal-backdrop' : 'modal-overlay', backdropClass]"
      @click="onBackdropClick"
    >
      <div :class="['modal-content', contentClass]" @click.stop>
        <div class="modal-header">
          <component :is="titleTag" class="modal-title">
            <slot name="title">{{ title }}</slot>
          </component>
          <button class="btn-close" @click="emit('close')" aria-label="Schließen"></button>
        </div>

        <div class="modal-body">
          <slot />
        </div>

        <div class="modal-footer">
          <slot name="footer" />
        </div>
      </div>
    </div>
  </Teleport>
</template>
