/**
 * Die Rechnung hinter der Statistik (`StatsView.vue`): Zeitraum, Punkte je
 * Mitglied, Ausgleich-Punkte, Diagrammfarben und die Datensätze der drei
 * Diagramme. Alles rein — die Komponente hält nur Laden, Auswahl und die
 * Chart.js-Optionen.
 */
import type { HouseholdMember } from '@/types/households'
import type { Settlement } from '@/types/Settlement'
import { MEMBER_COLORS } from './memberColors'

export type TimePeriod = 'all' | 'week' | 'month' | 'year'
export type TrendAggregation = 'weekly' | 'monthly'

type StatsMember = Pick<HouseholdMember, 'user_id' | 'display_name' | 'user_color'>

/** Was die Statistik von einer Erledigung braucht. */
interface StatsCompletion {
  completed_at: string
  user_id: string
  effort_override: number // ALWAYS set: Single Source of Truth for historical points
}

// Eigene Farbe für ausgeglichene (Ausgleich-)Punkte, klar abgesetzt von den
// Member-Farben der Aufgaben-Punkte.
const SETTLED_COLOR = '#f59e0b'

// Stichtag für den gewählten Zeitraum (null = Gesamt). Wird sowohl für
// Completions als auch für Ausgleiche verwendet.
export const cutoffForPeriod = (period: TimePeriod, now: Date): Date | null => {
  if (period === 'all') return null
  const cutoff = new Date(now)
  if (period === 'week') {
    cutoff.setDate(now.getDate() - 7)
  } else if (period === 'month') {
    cutoff.setMonth(now.getMonth() - 1)
  } else if (period === 'year') {
    cutoff.setFullYear(now.getFullYear() - 1)
  }
  return cutoff
}

// Filtere Completions nach Zeitraum
export const completionsSince = <T extends StatsCompletion>(
  completions: T[],
  cutoff: Date | null,
): T[] => {
  if (!cutoff) return completions
  return completions.filter((c) => new Date(c.completed_at) >= cutoff)
}

// Ausgeglichene Punkte pro Member (die ein Member kompensiert hat, also als
// from_user_id), gefiltert nach Zeitraum über settled_at.
export const settledPointsByUser = (
  settlements: readonly Pick<Settlement, 'from_user_id' | 'points_settled' | 'settled_at'>[],
  cutoff: Date | null,
): Map<string, number> => {
  const map = new Map<string, number>()
  for (const s of settlements) {
    if (cutoff && s.settled_at && new Date(s.settled_at) < cutoff) continue
    map.set(s.from_user_id, (map.get(s.from_user_id) ?? 0) + s.points_settled)
  }
  return map
}

// Helper: Convert hex to rgba
export const hexToRgba = (hex: string, alpha: number = 1) => {
  const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex)
  if (!result) return `rgba(79, 70, 229, ${alpha})` // Fallback to primary color
  return `rgba(${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}, ${alpha})`
}

// Resolve a distinct, readable color per member for charts. Uses the member's
// chosen color, but if colors are missing or collide (e.g. legacy households
// where everyone defaulted to the same blue) it falls back to distinct palette
// colors by member order, so charts never render as one indistinguishable blob.
export const resolveMemberChartColors = (members: readonly StatsMember[]): Map<string, string> => {
  const map = new Map<string, string>()
  const used = new Set<string>()
  members.forEach((member, index) => {
    let color = member.user_color
    if (!color || used.has(color.toUpperCase())) {
      color =
        MEMBER_COLORS.find((c) => !used.has(c.toUpperCase())) ||
        MEMBER_COLORS[index % MEMBER_COLORS.length]
    }
    used.add(color.toUpperCase())
    map.set(member.user_id, color)
  })
  return map
}

/** Diagrammfarbe eines Mitglieds aus `resolveMemberChartColors`; Unbekannte bekommen die erste Palettenfarbe. */
const colorLookup =
  (colors: Map<string, string>) =>
  (userId: string): string =>
    colors.get(userId) || MEMBER_COLORS[0]

// ISO 8601 Wochennummer berechnen
const getISOWeekAndYear = (date: Date): { week: number; year: number } => {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))
  const dayNum = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - dayNum)
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7)
  return { week, year: d.getUTCFullYear() }
}

// Montag einer ISO-Woche berechnen (für Lücken-Füllung)
const getDateFromISOWeek = (week: number, year: number): Date => {
  const jan4 = new Date(Date.UTC(year, 0, 4))
  const dayOfWeek = jan4.getUTCDay() || 7
  const mondayWeek1 = new Date(jan4)
  mondayWeek1.setUTCDate(jan4.getUTCDate() - dayOfWeek + 1)
  const result = new Date(mondayWeek1)
  result.setUTCDate(mondayWeek1.getUTCDate() + (week - 1) * 7)
  return result
}

// Berechne Effort pro User basierend auf gefilterten Completions
export const sumEffortByUser = (
  completions: readonly StatsCompletion[],
  members: readonly StatsMember[],
): Map<string, number> | null => {
  if (!completions.length || !members.length) {
    return null
  }

  // Mappe user_id zu effort_total
  const effortMap = new Map<string, number>()

  completions.forEach((completion) => {
    // UNIFIED SOLUTION: Always use effort_override (Single Source of Truth)
    // effort_override is ALWAYS set (even for standard completions) to preserve historical data
    const effort = completion.effort_override

    const currentEffort = effortMap.get(completion.user_id) || 0
    effortMap.set(completion.user_id, currentEffort + effort)
  })

  return effortMap
}

// Pie Chart Data
export const buildPieChartData = (
  effortMap: Map<string, number> | null,
  settledByUser: Map<string, number>,
  members: readonly StatsMember[],
  chartColors: Map<string, string>,
) => {
  const colorFor = colorLookup(chartColors)
  if (!effortMap) {
    return null
  }

  // Erstelle Labels und Data Arrays
  const labels: string[] = []
  const data: number[] = []
  const backgroundColors: string[] = []
  const borderColors: string[] = []

  members.forEach((member) => {
    const effort = effortMap.get(member.user_id) || 0
    labels.push(member.display_name || 'Unbekannt')
    data.push(effort)
    backgroundColors.push(hexToRgba(colorFor(member.user_id), 0.9))
    borderColors.push(colorFor(member.user_id))
  })

  // Ausgleich-Punkte als eigene Slices in der Ausgleich-Farbe (Amber) anhängen,
  // Rand in der Member-Farbe zur Zuordnung. Eine Pie-Slice kann nicht zweifarbig
  // sein, daher pro Member eine separate Slice statt Stapelung.
  members.forEach((member) => {
    const settled = settledByUser.get(member.user_id) || 0
    if (settled <= 0) return
    labels.push(`Ausgleich: ${member.display_name || 'Unbekannt'}`)
    data.push(settled)
    backgroundColors.push(hexToRgba(SETTLED_COLOR, 0.85))
    borderColors.push(colorFor(member.user_id))
  })

  return {
    labels,
    datasets: [
      {
        label: 'Aufwand (gewichtet)',
        data,
        backgroundColor: backgroundColors,
        borderColor: borderColors,
        borderWidth: 2,
        hoverOffset: 8,
      },
    ],
  }
}

// Bar Chart Data
export const buildBarChartData = (
  effortMap: Map<string, number> | null,
  settledByUser: Map<string, number>,
  members: readonly StatsMember[],
  chartColors: Map<string, string>,
) => {
  const colorFor = colorLookup(chartColors)
  if (!effortMap) {
    return null
  }

  // Erstelle Labels und Data Arrays
  const labels: string[] = []
  const data: number[] = []
  const settledData: number[] = []
  const backgroundColors: string[] = []
  const borderColors: string[] = []

  members.forEach((member) => {
    const effort = effortMap.get(member.user_id) || 0
    labels.push(member.display_name || 'Unbekannt')
    data.push(effort)
    settledData.push(settledByUser.get(member.user_id) || 0)
    backgroundColors.push(hexToRgba(colorFor(member.user_id), 0.85))
    borderColors.push(colorFor(member.user_id))
  })

  const hasSettled = settledData.some((v) => v > 0)

  return {
    labels,
    datasets: [
      {
        label: 'Aufgaben',
        data,
        backgroundColor: backgroundColors,
        borderColor: borderColors,
        borderWidth: 2,
        borderRadius: 6,
        stack: 'punkte',
      },
      // Ausgleich-Punkte gestapelt obendrauf, in eigener Farbe.
      ...(hasSettled
        ? [
            {
              label: 'Ausgleich',
              data: settledData,
              backgroundColor: hexToRgba(SETTLED_COLOR, 0.85),
              borderColor: SETTLED_COLOR,
              borderWidth: 2,
              borderRadius: 6,
              stack: 'punkte',
            },
          ]
        : []),
    ],
  }
}

// Line Chart Data - Verlaufsgrafik
export const buildLineChartData = (
  completions: readonly StatsCompletion[],
  members: readonly StatsMember[],
  aggregation: TrendAggregation,
  chartColors: Map<string, string>,
) => {
  const colorFor = colorLookup(chartColors)
  if (!completions.length || !members.length) {
    return null
  }

  const isWeekly = aggregation === 'weekly'

  const getBucketKey = (dateStr: string): string => {
    const date = new Date(dateStr)
    if (isWeekly) {
      const { week, year } = getISOWeekAndYear(date)
      return `${year}-W${String(week).padStart(2, '0')}`
    } else {
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
    }
  }

  const getBucketLabel = (key: string): string => {
    if (isWeekly) {
      const week = parseInt(key.split('-W')[1], 10)
      return `KW ${week}`
    } else {
      const [year, month] = key.split('-')
      const monthNames = [
        'Jan',
        'Feb',
        'Mär',
        'Apr',
        'Mai',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Okt',
        'Nov',
        'Dez',
      ]
      return `${monthNames[parseInt(month, 10) - 1]} ${year}`
    }
  }

  // Punkte pro User pro Bucket aggregieren
  const bucketMap = new Map<string, Map<string, number>>()
  completions.forEach((completion) => {
    const key = getBucketKey(completion.completed_at)
    if (!bucketMap.has(key)) {
      bucketMap.set(key, new Map())
    }
    const userMap = bucketMap.get(key)!
    const current = userMap.get(completion.user_id) || 0
    userMap.set(completion.user_id, current + completion.effort_override)
  })

  const sortedKeys = Array.from(bucketMap.keys()).sort()

  // Lücken füllen (leere Wochen/Monate = 0)
  const allKeys: string[] = []
  if (sortedKeys.length > 0) {
    if (isWeekly) {
      const firstWeekStr = sortedKeys[0].split('-W')[1]
      const firstYear = parseInt(sortedKeys[0].split('-W')[0], 10)
      const lastWeekStr = sortedKeys[sortedKeys.length - 1].split('-W')[1]
      const lastYear = parseInt(sortedKeys[sortedKeys.length - 1].split('-W')[0], 10)

      const firstDate = getDateFromISOWeek(parseInt(firstWeekStr, 10), firstYear)
      const lastDate = getDateFromISOWeek(parseInt(lastWeekStr, 10), lastYear)

      const current = new Date(firstDate)
      while (current <= lastDate) {
        const { week, year } = getISOWeekAndYear(current)
        const key = `${year}-W${String(week).padStart(2, '0')}`
        if (!allKeys.includes(key)) {
          allKeys.push(key)
        }
        current.setDate(current.getDate() + 7)
      }
    } else {
      const [firstYear, firstMonth] = sortedKeys[0].split('-').map(Number)
      const [lastYear, lastMonth] = sortedKeys[sortedKeys.length - 1].split('-').map(Number)

      let y = firstYear
      let m = firstMonth
      while (y < lastYear || (y === lastYear && m <= lastMonth)) {
        allKeys.push(`${y}-${String(m).padStart(2, '0')}`)
        m++
        if (m > 12) {
          m = 1
          y++
        }
      }
    }
  }

  const labels = allKeys.map(getBucketLabel)

  // Ein Dataset pro Mitglied
  const datasets: Array<{
    label: string
    data: number[]
    borderColor: string
    backgroundColor: string
    borderWidth: number
    pointRadius: number
    pointHoverRadius: number
    pointBackgroundColor: string
    tension: number
    fill: boolean
    borderDash?: number[]
  }> = members.map((member) => ({
    label: member.display_name || 'Unbekannt',
    data: allKeys.map((key) => {
      const userMap = bucketMap.get(key)
      return userMap?.get(member.user_id) || 0
    }),
    borderColor: colorFor(member.user_id),
    backgroundColor: hexToRgba(colorFor(member.user_id), 0.1),
    borderWidth: 2,
    pointRadius: 3,
    pointHoverRadius: 6,
    pointBackgroundColor: colorFor(member.user_id),
    tension: 0.3,
    fill: false,
  }))

  // Gesamt-Linie (gestrichelt)
  const gesamtData = allKeys.map((key) => {
    const userMap = bucketMap.get(key)
    if (!userMap) return 0
    let total = 0
    userMap.forEach((val) => {
      total += val
    })
    return total
  })

  datasets.push({
    label: 'Gesamt',
    data: gesamtData,
    borderColor: '#1e293b',
    backgroundColor: hexToRgba('#1e293b', 0.05),
    borderWidth: 2.5,
    pointRadius: 3,
    pointHoverRadius: 6,
    pointBackgroundColor: '#1e293b',
    tension: 0.3,
    fill: false,
    borderDash: [6, 3],
  })

  return { labels, datasets }
}
