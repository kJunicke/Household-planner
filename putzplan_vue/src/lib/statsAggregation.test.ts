import { describe, expect, it } from 'vitest'

import {
  buildBarChartData,
  buildLineChartData,
  buildPieChartData,
  completionsSince,
  cutoffForPeriod,
  hexToRgba,
  resolveMemberChartColors,
  settledPointsByUser,
  sumEffortByUser,
} from './statsAggregation'

const anna = { user_id: 'a', display_name: 'Anna', user_color: '#4A90E2' }
const ben = { user_id: 'b', display_name: 'Ben', user_color: '#E74C3C' }
const members = [anna, ben]
const colors = resolveMemberChartColors(members)

const done = (completed_at: string, user_id: string, effort_override: number) => ({
  completed_at,
  user_id,
  effort_override,
})

describe('cutoffForPeriod', () => {
  const now = new Date(2026, 2, 31, 15, 30) // 31. März 2026, 15:30 Ortszeit

  it('Gesamt hat keinen Stichtag', () => {
    expect(cutoffForPeriod('all', now)).toBeNull()
  })

  it('Woche, Monat, Jahr gehen von jetzt zurück, mit Uhrzeit', () => {
    expect(cutoffForPeriod('week', now)).toEqual(new Date(2026, 2, 24, 15, 30))
    expect(cutoffForPeriod('year', now)).toEqual(new Date(2025, 2, 31, 15, 30))
  })

  it('Monat über setMonth: der 31. läuft in den Folgemonat über', () => {
    // 31. Februar gibt es nicht → 3. März. So rechnete die Ansicht schon immer.
    expect(cutoffForPeriod('month', now)).toEqual(new Date(2026, 2, 3, 15, 30))
  })

  it('verändert das übergebene Datum nicht', () => {
    const copy = new Date(now)
    cutoffForPeriod('year', now)
    expect(now).toEqual(copy)
  })
})

describe('completionsSince', () => {
  const list = [done('2026-03-01T10:00:00Z', 'a', 1), done('2026-03-10T10:00:00Z', 'b', 2)]

  it('ohne Stichtag dieselbe Liste', () => {
    expect(completionsSince(list, null)).toBe(list)
  })

  it('der Stichtag selbst zählt mit', () => {
    expect(completionsSince(list, new Date('2026-03-10T10:00:00Z'))).toEqual([list[1]])
  })
})

describe('settledPointsByUser', () => {
  const settlements = [
    { from_user_id: 'a', points_settled: 3, settled_at: '2026-03-01T10:00:00Z' },
    { from_user_id: 'a', points_settled: 4, settled_at: '2026-03-20T10:00:00Z' },
    { from_user_id: 'b', points_settled: 5, settled_at: '2026-03-21T10:00:00Z' },
  ]

  it('summiert je Mitglied, das ausgeglichen hat', () => {
    expect(settledPointsByUser(settlements, null)).toEqual(
      new Map([
        ['a', 7],
        ['b', 5],
      ]),
    )
  })

  it('lässt Ausgleiche vor dem Stichtag weg', () => {
    expect(settledPointsByUser(settlements, new Date('2026-03-10T00:00:00Z'))).toEqual(
      new Map([
        ['a', 4],
        ['b', 5],
      ]),
    )
  })
})

describe('hexToRgba', () => {
  it('mit und ohne Raute, Groß- und Kleinschreibung', () => {
    expect(hexToRgba('#4A90E2', 0.9)).toBe('rgba(74, 144, 226, 0.9)')
    expect(hexToRgba('f59e0b', 0.85)).toBe('rgba(245, 158, 11, 0.85)')
    expect(hexToRgba('#1e293b')).toBe('rgba(30, 41, 59, 1)')
  })

  it('Unlesbares fällt auf die Primärfarbe zurück', () => {
    expect(hexToRgba('blue', 0.1)).toBe('rgba(79, 70, 229, 0.1)')
    expect(hexToRgba('#abc', 0.5)).toBe('rgba(79, 70, 229, 0.5)')
  })
})

describe('resolveMemberChartColors', () => {
  it('nimmt die gewählte Farbe, solange sie frei ist', () => {
    expect(colors).toEqual(
      new Map([
        ['a', '#4A90E2'],
        ['b', '#E74C3C'],
      ]),
    )
  })

  it('doppelte (auch anders geschriebene) oder fehlende Farben bekommen die erste freie', () => {
    const resolved = resolveMemberChartColors([
      { user_id: 'a', display_name: 'A', user_color: '#4a90e2' },
      { user_id: 'b', display_name: 'B', user_color: '#4A90E2' },
      { user_id: 'c', display_name: 'C', user_color: '' },
    ])
    expect(resolved).toEqual(
      new Map([
        ['a', '#4a90e2'],
        ['b', '#E74C3C'],
        ['c', '#2ECC71'],
      ]),
    )
  })
})

describe('sumEffortByUser', () => {
  it('null, solange Erledigungen oder Mitglieder fehlen', () => {
    expect(sumEffortByUser([], members)).toBeNull()
    expect(sumEffortByUser([done('2026-03-01T10:00:00Z', 'a', 1)], [])).toBeNull()
  })

  it('summiert effort_override je Mitglied', () => {
    const list = [
      done('2026-03-01T10:00:00Z', 'a', 2),
      done('2026-03-02T10:00:00Z', 'a', 3),
      done('2026-03-03T10:00:00Z', 'b', 1),
    ]
    expect(sumEffortByUser(list, members)).toEqual(
      new Map([
        ['a', 5],
        ['b', 1],
      ]),
    )
  })
})

describe('buildPieChartData', () => {
  it('null ohne Punkte', () => {
    expect(buildPieChartData(null, new Map(), members, colors)).toBeNull()
  })

  it('ein Stück je Mitglied, Ausgleich als eigenes Stück in Amber mit Mitgliedsrand', () => {
    const effort = new Map([['a', 5]])
    const settled = new Map([['b', 2]])
    expect(buildPieChartData(effort, settled, members, colors)).toEqual({
      labels: ['Anna', 'Ben', 'Ausgleich: Ben'],
      datasets: [
        {
          label: 'Aufwand (gewichtet)',
          data: [5, 0, 2],
          backgroundColor: [
            'rgba(74, 144, 226, 0.9)',
            'rgba(231, 76, 60, 0.9)',
            'rgba(245, 158, 11, 0.85)',
          ],
          borderColor: ['#4A90E2', '#E74C3C', '#E74C3C'],
          borderWidth: 2,
          hoverOffset: 8,
        },
      ],
    })
  })

  it('Mitglied ohne Namen heißt „Unbekannt“', () => {
    const nameless = [{ ...anna, display_name: '' }]
    const data = buildPieChartData(new Map([['a', 1]]), new Map([['a', 1]]), nameless, colors)
    expect(data?.labels).toEqual(['Unbekannt', 'Ausgleich: Unbekannt'])
  })
})

describe('buildBarChartData', () => {
  it('ohne Ausgleich nur der Aufgaben-Stapel', () => {
    const data = buildBarChartData(new Map([['a', 5]]), new Map(), members, colors)
    expect(data).toEqual({
      labels: ['Anna', 'Ben'],
      datasets: [
        {
          label: 'Aufgaben',
          data: [5, 0],
          backgroundColor: ['rgba(74, 144, 226, 0.85)', 'rgba(231, 76, 60, 0.85)'],
          borderColor: ['#4A90E2', '#E74C3C'],
          borderWidth: 2,
          borderRadius: 6,
          stack: 'punkte',
        },
      ],
    })
  })

  it('mit Ausgleich ein zweiter Stapel obendrauf', () => {
    const data = buildBarChartData(new Map([['a', 5]]), new Map([['b', 3]]), members, colors)
    expect(data?.datasets[1]).toEqual({
      label: 'Ausgleich',
      data: [0, 3],
      backgroundColor: 'rgba(245, 158, 11, 0.85)',
      borderColor: '#f59e0b',
      borderWidth: 2,
      borderRadius: 6,
      stack: 'punkte',
    })
  })
})

describe('buildLineChartData', () => {
  it('null ohne Erledigungen oder ohne Mitglieder', () => {
    expect(buildLineChartData([], members, 'weekly', colors)).toBeNull()
    expect(
      buildLineChartData([done('2026-03-01T10:00:00Z', 'a', 1)], [], 'weekly', colors),
    ).toBeNull()
  })

  it('wöchentlich: ISO-Wochen über den Jahreswechsel, Lücken als 0, Gesamtlinie', () => {
    const list = [
      done('2026-12-21T10:00:00Z', 'a', 2), // KW 52
      done('2027-01-05T10:00:00Z', 'b', 3), // KW 1 (2027)
      done('2027-01-06T10:00:00Z', 'a', 1), // KW 1 (2027)
    ]
    const data = buildLineChartData(list, members, 'weekly', colors)
    // 2026 hat 53 ISO-Wochen.
    expect(data?.labels).toEqual(['KW 52', 'KW 53', 'KW 1'])
    expect(data?.datasets.map((d) => [d.label, d.data])).toEqual([
      ['Anna', [2, 0, 1]],
      ['Ben', [0, 0, 3]],
      ['Gesamt', [2, 0, 4]],
    ])
    expect(data?.datasets[0]).toMatchObject({
      borderColor: '#4A90E2',
      backgroundColor: 'rgba(74, 144, 226, 0.1)',
      pointBackgroundColor: '#4A90E2',
      borderWidth: 2,
      pointRadius: 3,
      pointHoverRadius: 6,
      tension: 0.3,
      fill: false,
    })
    expect(data?.datasets[0]).not.toHaveProperty('borderDash')
    expect(data?.datasets[2]).toEqual({
      label: 'Gesamt',
      data: [2, 0, 4],
      borderColor: '#1e293b',
      backgroundColor: 'rgba(30, 41, 59, 0.05)',
      borderWidth: 2.5,
      pointRadius: 3,
      pointHoverRadius: 6,
      pointBackgroundColor: '#1e293b',
      tension: 0.3,
      fill: false,
      borderDash: [6, 3],
    })
  })

  it('wöchentlich über die Zeitumstellung: keine Woche doppelt oder verloren', () => {
    const list = [done('2026-03-16T10:00:00Z', 'a', 1), done('2026-04-06T10:00:00Z', 'a', 1)]
    const data = buildLineChartData(list, members, 'weekly', colors)
    expect(data?.labels).toEqual(['KW 12', 'KW 13', 'KW 14', 'KW 15'])
  })

  it('monatlich: Lücken über den Jahreswechsel, deutsche Monatskürzel', () => {
    const list = [done('2026-11-15T10:00:00Z', 'a', 2), done('2027-03-02T10:00:00Z', 'b', 1)]
    const data = buildLineChartData(list, members, 'monthly', colors)
    expect(data?.labels).toEqual(['Nov 2026', 'Dez 2026', 'Jan 2027', 'Feb 2027', 'Mär 2027'])
    expect(data?.datasets.map((d) => d.data)).toEqual([
      [2, 0, 0, 0, 0],
      [0, 0, 0, 0, 1],
      [2, 0, 0, 0, 1],
    ])
  })
})
