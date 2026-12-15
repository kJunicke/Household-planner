<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { Pie, Bar, Line } from 'vue-chartjs'
import {
  Chart as ChartJS,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  BarElement,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
} from 'chart.js'
import { useHouseholdStore } from '../stores/householdStore'
import { useTaskStore } from '../stores/taskStore'
import { useSettlementStore } from '../stores/settlementStore'
import {
  buildBarChartData,
  buildLineChartData,
  buildPieChartData,
  completionsSince,
  cutoffForPeriod,
  resolveMemberChartColors,
  settledPointsByUser,
  sumEffortByUser,
  type TimePeriod,
  type TrendAggregation,
} from '../lib/statsAggregation'

ChartJS.register(
  Title,
  Tooltip,
  Legend,
  ArcElement,
  BarElement,
  LineElement,
  PointElement,
  CategoryScale,
  LinearScale,
)

const householdStore = useHouseholdStore()
const taskStore = useTaskStore()
const settlementStore = useSettlementStore()

const selectedPeriod = ref<TimePeriod>('all')

const trendAggregation = ref<TrendAggregation>('weekly')

interface CompletionWithDetails {
  completion_id: string
  completed_at: string
  user_id: string
  task_id: string
  effort_override: number // ALWAYS set: Single Source of Truth for historical points
  completion_note: string | null
  tasks: {
    title: string
  }
  household_members: {
    display_name: string
  }
}

const allCompletions = ref<CompletionWithDetails[]>([])
const isLoading = ref(true)

onMounted(async () => {
  try {
    const data = await taskStore.fetchCompletions()
    allCompletions.value = data as CompletionWithDetails[]
    await settlementStore.loadSettlements()
  } catch (error) {
    console.error('Error loading completions:', error)
  } finally {
    isLoading.value = false
  }
})

// Die Rechnung steht in `lib/statsAggregation.ts`; hier bleibt die Reaktivität.
// Der Stichtag hängt nur am gewählten Zeitraum: „jetzt“ ist der Moment der Wahl.
const periodCutoff = computed(() => cutoffForPeriod(selectedPeriod.value, new Date()))
const filteredCompletions = computed(() =>
  completionsSince(allCompletions.value, periodCutoff.value),
)
const settledByUser = computed(() =>
  settledPointsByUser(settlementStore.settlements, periodCutoff.value),
)
const memberChartColors = computed(() => resolveMemberChartColors(householdStore.householdMembers))
const effortByUser = computed(() =>
  sumEffortByUser(filteredCompletions.value, householdStore.householdMembers),
)
const pieChartData = computed(() =>
  buildPieChartData(
    effortByUser.value,
    settledByUser.value,
    householdStore.householdMembers,
    memberChartColors.value,
  ),
)
const barChartData = computed(() =>
  buildBarChartData(
    effortByUser.value,
    settledByUser.value,
    householdStore.householdMembers,
    memberChartColors.value,
  ),
)
const lineChartData = computed(() =>
  buildLineChartData(
    allCompletions.value,
    householdStore.householdMembers,
    trendAggregation.value,
    memberChartColors.value,
  ),
)

const pieChartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      position: 'bottom' as const,
      labels: {
        padding: 16,
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 13,
          weight: 500 as const,
        },
        color: '#1e293b',
        usePointStyle: true,
        pointStyle: 'circle',
      },
    },
    title: {
      display: true,
      text: 'Aufgabenverteilung',
      font: {
        family: 'Inter, system-ui, sans-serif',
        size: 16,
        weight: 600 as const,
      },
      color: '#1e293b',
      padding: {
        bottom: 20,
      },
    },
    tooltip: {
      backgroundColor: '#1e293b',
      padding: 12,
      cornerRadius: 8,
      titleFont: {
        family: 'Inter, system-ui, sans-serif',
        size: 13,
        weight: 600 as const,
      },
      bodyFont: {
        family: 'Inter, system-ui, sans-serif',
        size: 13,
      },
      callbacks: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        label: function (context: any) {
          const label = context.label || ''
          const value = context.parsed || 0
          const total = context.dataset.data.reduce((a: number, b: number) => a + b, 0)
          const percentage = total > 0 ? ((value / total) * 100).toFixed(1) : '0.0'
          return ` ${label}: ${value} Punkte (${percentage}%)`
        },
      },
    },
  },
}

const barChartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      display: true,
      position: 'bottom' as const,
      labels: {
        font: { family: 'Inter, system-ui, sans-serif', size: 12 },
        color: '#64748b',
        usePointStyle: true,
        boxWidth: 8,
      },
    },
    title: {
      display: true,
      text: 'Punkteverteilung',
      font: {
        family: 'Inter, system-ui, sans-serif',
        size: 16,
        weight: 600 as const,
      },
      color: '#1e293b',
      padding: {
        bottom: 20,
      },
    },
    tooltip: {
      backgroundColor: '#1e293b',
      padding: 12,
      cornerRadius: 8,
      titleFont: {
        family: 'Inter, system-ui, sans-serif',
        size: 13,
        weight: 600 as const,
      },
      bodyFont: {
        family: 'Inter, system-ui, sans-serif',
        size: 13,
      },
      callbacks: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        label: function (context: any) {
          const dataset = context.dataset.label || ''
          const value = context.parsed.y || 0
          return ` ${dataset}: ${value} Punkte`
        },
      },
    },
  },
  scales: {
    x: {
      stacked: true,
      grid: {
        display: false,
      },
      ticks: {
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 13,
          weight: 500 as const,
        },
        color: '#64748b',
      },
    },
    y: {
      stacked: true,
      beginAtZero: true,
      grid: {
        color: '#e2e8f0',
        lineWidth: 1,
      },
      border: {
        display: false,
      },
      ticks: {
        stepSize: 1,
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 12,
        },
        color: '#64748b',
        padding: 8,
      },
    },
  },
}

const lineChartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  interaction: {
    mode: 'index' as const,
    intersect: false,
  },
  plugins: {
    legend: {
      position: 'bottom' as const,
      labels: {
        padding: 12,
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 12,
          weight: 500 as const,
        },
        color: '#1e293b',
        usePointStyle: true,
        pointStyle: 'circle',
      },
    },
    title: {
      display: true,
      text:
        trendAggregation.value === 'weekly' ? 'Punkteverlauf (Wochen)' : 'Punkteverlauf (Monate)',
      font: {
        family: 'Inter, system-ui, sans-serif',
        size: 16,
        weight: 600 as const,
      },
      color: '#1e293b',
      padding: {
        bottom: 16,
      },
    },
    tooltip: {
      backgroundColor: '#1e293b',
      padding: 12,
      cornerRadius: 8,
      titleFont: {
        family: 'Inter, system-ui, sans-serif',
        size: 13,
        weight: 600 as const,
      },
      bodyFont: {
        family: 'Inter, system-ui, sans-serif',
        size: 13,
      },
      callbacks: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        label: function (context: any) {
          const label = context.dataset.label || ''
          const value = context.parsed.y || 0
          return ` ${label}: ${value} Punkte`
        },
      },
    },
  },
  scales: {
    x: {
      grid: {
        display: false,
      },
      ticks: {
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 11,
        },
        color: '#64748b',
        maxRotation: 45,
        autoSkip: true,
        maxTicksLimit: 12,
      },
    },
    y: {
      beginAtZero: true,
      grid: {
        color: '#e2e8f0',
        lineWidth: 1,
      },
      border: {
        display: false,
      },
      ticks: {
        stepSize: 1,
        font: {
          family: 'Inter, system-ui, sans-serif',
          size: 12,
        },
        color: '#64748b',
        padding: 8,
      },
    },
  },
}))
</script>

<template>
  <div class="page-container">
    <div class="container mt-4">
      <!-- Titel kommt vom Reiter darüber -->

      <!-- Loading State -->
      <div v-if="isLoading" class="empty-state">
        <div class="spinner-border text-primary" role="status">
          <span class="visually-hidden">Laden...</span>
        </div>
        <p>Lade Statistiken...</p>
      </div>

      <template v-else>
        <!-- Zeitraum-Filter (Segmented Control) -->
        <div class="segmented-control mb-4">
          <button
            @click="selectedPeriod = 'all'"
            :class="['segment', selectedPeriod === 'all' && 'active']"
          >
            Gesamt
          </button>
          <button
            @click="selectedPeriod = 'week'"
            :class="['segment', selectedPeriod === 'week' && 'active']"
          >
            Woche
          </button>
          <button
            @click="selectedPeriod = 'month'"
            :class="['segment', selectedPeriod === 'month' && 'active']"
          >
            Monat
          </button>
          <button
            @click="selectedPeriod = 'year'"
            :class="['segment', selectedPeriod === 'year' && 'active']"
          >
            Jahr
          </button>
        </div>

        <div class="row g-4">
          <!-- Bar Chart - Punkteverteilung -->
          <div class="col-12 col-lg-6">
            <div class="card shadow-sm">
              <div class="card-body p-4">
                <div v-if="barChartData" class="chart-container">
                  <Bar :data="barChartData" :options="barChartOptions" />
                </div>
                <div v-else class="text-center text-muted py-5">
                  <i class="bi bi-bar-chart fs-1 d-block mb-3"></i>
                  <p>Noch keine Daten verfügbar</p>
                </div>
              </div>
            </div>
          </div>

          <!-- Pie Chart - Aufgabenverteilung -->
          <div class="col-12 col-lg-6">
            <div class="card shadow-sm">
              <div class="card-body p-4">
                <div v-if="pieChartData" class="chart-container">
                  <Pie :data="pieChartData" :options="pieChartOptions" />
                </div>
                <div v-else class="text-center text-muted py-5">
                  <i class="bi bi-pie-chart fs-1 d-block mb-3"></i>
                  <p>Noch keine Daten verfügbar</p>
                </div>
              </div>
            </div>
          </div>

          <!-- Line Chart - Verlaufsgrafik -->
          <div class="col-12">
            <div class="card shadow-sm">
              <div class="card-body p-4">
                <div class="trend-toggle mb-3">
                  <button
                    @click="trendAggregation = 'weekly'"
                    :class="[
                      'btn',
                      'btn-sm',
                      trendAggregation === 'weekly' ? 'btn-primary' : 'btn-outline-primary',
                    ]"
                  >
                    Pro Woche
                  </button>
                  <button
                    @click="trendAggregation = 'monthly'"
                    :class="[
                      'btn',
                      'btn-sm',
                      trendAggregation === 'monthly' ? 'btn-primary' : 'btn-outline-primary',
                    ]"
                  >
                    Pro Monat
                  </button>
                </div>
                <div v-if="lineChartData" class="chart-container chart-container--trend">
                  <Line :data="lineChartData" :options="lineChartOptions" />
                </div>
                <div v-else class="text-center text-muted py-5">
                  <i class="bi bi-graph-up fs-1 d-block mb-3"></i>
                  <p>Noch keine Verlaufsdaten verfügbar</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
/* Use global .page-title from base.css - no override needed */

/* Segmented control (iOS-style): one connected pill, active segment elevated */
.segmented-control {
  display: flex;
  gap: 2px;
  padding: 4px;
  background: var(--color-background);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
}

.segment {
  flex: 1;
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-md);
  font-weight: 600;
  padding: 0.5rem 0.25rem;
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: all var(--transition-base);
  white-space: nowrap;
}

.segment:hover:not(.active) {
  color: var(--color-text-primary);
}

.segment.active {
  background: var(--color-background-elevated);
  color: var(--color-primary);
  box-shadow: var(--shadow-sm);
}

@media (max-width: 480px) {
  .segment {
    font-size: var(--font-sm);
    padding: 0.45rem 0.2rem;
  }
}

.chart-container {
  position: relative;
  height: 360px;
  padding: 1rem;
}

/* Card Styling für Charts */
.card {
  transition: all var(--transition-base);
  border: 1px solid var(--color-border);
}

.card:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow-lg);
  border-color: var(--color-border-hover);
}

.card-body {
  padding: 0.75rem;
}

.trend-toggle {
  display: flex;
  gap: 0.5rem;
}

.trend-toggle .btn {
  flex: 0 1 auto;
  min-width: 100px;
}

.chart-container--trend {
  height: 400px;
}

@media (max-width: 480px) {
  .chart-container--trend {
    height: 300px;
  }

  .trend-toggle .btn-sm {
    font-size: 0.75rem;
    padding: 0.4rem 0.6rem;
  }
}
</style>
