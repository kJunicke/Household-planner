<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import HistoryView from './HistoryView.vue'
import StatsView from './StatsView.vue'

type VerlaufTab = 'eintraege' | 'punkte'

// Der Untertab steht in der Adresse (?tab=punkte, ohne = Einträge), damit der
// Assistent und alte Lesezeichen auf /stats direkt zu den Punkten führen.
const route = useRoute()
const router = useRouter()

const activeTab = computed<VerlaufTab>(() =>
  route.query.tab === 'punkte' ? 'punkte' : 'eintraege',
)

const selectTab = (tab: VerlaufTab) => {
  if (tab === activeTab.value) return
  void router.replace({ name: 'history', query: tab === 'eintraege' ? {} : { tab } })
}
</script>

<template>
  <div class="verlauf-wrapper">
    <div class="subtab-bar">
      <button
        :class="['subtab-chip', activeTab === 'eintraege' && 'active']"
        @click="selectTab('eintraege')"
      >
        <i class="bi bi-clock-history me-1"></i> Einträge
      </button>
      <button
        :class="['subtab-chip', activeTab === 'punkte' && 'active']"
        @click="selectTab('punkte')"
      >
        <i class="bi bi-pie-chart me-1"></i> Punkte
      </button>
    </div>

    <HistoryView v-if="activeTab === 'eintraege'" />
    <StatsView v-else />
  </div>
</template>

<style scoped>
.verlauf-wrapper {
  display: flex;
  flex-direction: column;
  min-height: 100%;
}

.subtab-bar {
  display: flex;
  gap: 8px;
  padding: 10px 16px 0;
  background: var(--color-background-elevated);
  border-bottom: 1px solid var(--color-border);
  position: sticky;
  top: 0;
  z-index: 10;
}

.subtab-chip {
  padding: 8px 16px;
  background: none;
  border: none;
  border-bottom: 3px solid transparent;
  color: var(--color-text-secondary);
  font-size: 0.9rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  transition: all 0.2s ease;
  -webkit-tap-highlight-color: transparent;
  margin-bottom: -1px;
}

.subtab-chip:hover {
  color: var(--color-text-primary);
}

.subtab-chip.active {
  color: var(--color-primary);
  font-weight: 600;
  border-bottom-color: var(--color-primary);
}
</style>
