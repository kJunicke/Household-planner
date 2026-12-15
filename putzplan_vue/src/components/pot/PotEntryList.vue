<script setup lang="ts">
/**
 * Die Liste „Ausgaben und Rückzahlungen“ eines Topfs, neueste zuerst. Ein
 * Tipp auf einen Eintrag meldet ihn per `edit` an `PotDetail.vue`, das die
 * Bearbeiten-Modals hält.
 */
import { computed } from 'vue'
import { usePotStore } from '@/stores/potStore'
import { formatCents } from '@/lib/potLedger'
import { entryChangeLine } from '@/lib/potEntryChange'
import { potEntries, type PotEntry } from '@/lib/potEntries'
import { flashedPotIds } from '@/lib/assistant/followApp'
import { FLASH_CLASS } from '@/lib/assistant/flash'
import type { PotExpense, PotRepayment } from '@/types/Pot'

const props = defineProps<{ potId: string; isOpen: boolean }>()

defineEmits<{ edit: [entry: PotEntry] }>()

const potStore = usePotStore()

const entries = computed(() =>
  potEntries(potStore.expensesOf(props.potId), potStore.repaymentsOf(props.potId)),
)

const splitLabel: Record<PotExpense['split_kind'], string> = {
  equal: 'gleich',
  whole_group: 'ganze Gruppe',
  ratio: 'nach Verhältnis',
  percent: 'nach Prozent',
  exact: 'nach Beträgen',
}

/** Euro je Person einer Ausgabe, in Topf-Reihenfolge. */
const shareRows = (e: PotExpense) =>
  [...potStore.sharesOf(e)].map(([id, cents]) => ({
    id,
    name: potStore.participantName(id),
    cents,
  }))

const formatDay = (isoDate: string) => isoDate.split('-').reverse().join('.')

/** „eingetragen von …“ bzw. „zuletzt geändert von …“ unter jedem Eintrag. */
const changeLine = (entry: PotExpense | PotRepayment) =>
  entryChangeLine({
    createdAt: entry.created_at,
    updatedAt: entry.updated_at,
    changedByName: potStore.participantExists(entry.updated_by_participant_id)
      ? potStore.participantName(entry.updated_by_participant_id)
      : null,
  })
</script>

<template>
  <div v-if="entries.length === 0" class="empty-state">
    <i class="bi bi-receipt"></i>
    <p>Noch keine Ausgaben eingetragen</p>
  </div>
  <div v-else class="expense-list">
    <template v-for="entry in entries" :key="entry.id">
      <button
        v-if="entry.kind === 'expense'"
        type="button"
        :class="['expense-item', { [FLASH_CLASS]: flashedPotIds.has(entry.id) }]"
        :disabled="!isOpen"
        @click="$emit('edit', entry)"
      >
        <div class="expense-info">
          <div class="expense-title">{{ entry.expense.description }}</div>
          <div class="expense-meta">
            {{ potStore.participantName(entry.expense.payer_participant_id) }} hat bezahlt ·
            {{ formatDay(entry.day) }}
          </div>
          <div class="expense-split">
            <span class="split-label">{{ splitLabel[entry.expense.split_kind] }}:</span>
            <span v-for="s in shareRows(entry.expense)" :key="s.id" class="split-share">
              {{ s.name }} {{ formatCents(s.cents) }}
            </span>
          </div>
          <div v-if="changeLine(entry.expense)" class="expense-change">
            {{ changeLine(entry.expense) }}
          </div>
        </div>
        <div class="expense-amount">{{ formatCents(entry.expense.amount_cents) }}</div>
      </button>
      <button
        v-else
        type="button"
        :class="['expense-item repayment-item', { [FLASH_CLASS]: flashedPotIds.has(entry.id) }]"
        :disabled="!isOpen || !!entry.repayment.settlement_id"
        @click="$emit('edit', entry)"
      >
        <i class="bi bi-arrow-left-right repayment-icon"></i>
        <div class="expense-info">
          <div class="expense-title">
            {{ potStore.participantName(entry.repayment.from_participant_id) }} an
            {{ potStore.participantName(entry.repayment.to_participant_id) }}
          </div>
          <div class="expense-meta">
            {{ entry.repayment.settlement_id ? 'Mit Ausgleich verrechnet' : 'Rückzahlung' }}
            · {{ formatDay(entry.day) }}
          </div>
          <div v-if="changeLine(entry.repayment)" class="expense-change">
            {{ changeLine(entry.repayment) }}
          </div>
        </div>
        <div class="expense-amount repayment-amount">
          {{ formatCents(entry.repayment.amount_cents) }}
        </div>
      </button>
    </template>
  </div>
</template>

<style scoped>
.expense-list {
  background: var(--color-background-elevated);
  border-radius: var(--radius-lg);
  padding: 0 var(--spacing-md);
  box-shadow: var(--shadow-sm);
}

.expense-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: var(--spacing-sm);
  padding: var(--spacing-sm) 0;
  border-bottom: 1px solid var(--color-border);
}

.expense-item:last-child {
  border-bottom: none;
}

.expense-info {
  min-width: 0;
}

.expense-title {
  font-weight: 500;
  overflow-wrap: anywhere;
}

.expense-meta,
.expense-change {
  font-size: 0.8rem;
  color: var(--color-text-secondary);
}

.expense-change {
  font-style: italic;
}

/* Ganze Zeile antippbar: öffnet den Eintrag zum Bearbeiten. */
button.expense-item {
  width: 100%;
  background: none;
  border: none;
  border-bottom: 1px solid var(--color-border);
  color: inherit;
  font: inherit;
  text-align: left;
  -webkit-tap-highlight-color: transparent;
}

button.expense-item:last-child {
  border-bottom: none;
}

button.expense-item:disabled {
  opacity: 1;
  cursor: default;
}

.expense-split {
  display: flex;
  flex-wrap: wrap;
  column-gap: 10px;
  font-size: 0.8rem;
  color: var(--color-text-secondary);
}

.split-share {
  white-space: nowrap;
}

.expense-amount {
  font-weight: 700;
  white-space: nowrap;
}

/* Rückzahlung ist keine Ausgabe: Pfeil, kursiv, gedämpfter Betrag. */
.repayment-item .expense-info {
  flex: 1;
}

.repayment-item .expense-title {
  font-weight: 400;
  font-style: italic;
}

.repayment-icon {
  color: var(--color-text-secondary);
  flex-shrink: 0;
}

.repayment-amount {
  font-weight: 500;
  color: var(--color-text-secondary);
}
</style>
