import { describe, expect, it } from 'vitest'

import { potEntries } from './potEntries'
import type { PotExpense, PotRepayment } from '@/types/Pot'

const expense = (id: string, spent_on: string, created_at: string): PotExpense => ({
  expense_id: id,
  pot_id: 'pot',
  household_id: 'h',
  payer_participant_id: 'anna',
  amount_cents: 1000,
  spent_on,
  description: id,
  split_kind: 'equal',
  split_values: { anna: 1 },
  updated_by_participant_id: null,
  created_at,
  updated_at: created_at,
})

const repayment = (id: string, paid_on: string, created_at: string): PotRepayment => ({
  repayment_id: id,
  pot_id: 'pot',
  household_id: 'h',
  from_participant_id: 'ben',
  to_participant_id: 'anna',
  amount_cents: 500,
  paid_on,
  updated_by_participant_id: null,
  created_at,
  updated_at: created_at,
})

describe('potEntries', () => {
  it('leer bleibt leer', () => {
    expect(potEntries([], [])).toEqual([])
  })

  it('mischt Ausgaben und Rückzahlungen, neuester Tag zuerst', () => {
    const entries = potEntries(
      [expense('e1', '2026-03-01', '2026-03-01T10:00:00Z')],
      [repayment('r1', '2026-03-05', '2026-03-05T10:00:00Z')],
    )
    expect(entries.map((e) => [e.kind, e.id, e.day])).toEqual([
      ['repayment', 'r1', '2026-03-05'],
      ['expense', 'e1', '2026-03-01'],
    ])
  })

  it('am selben Tag entscheidet die Anlage, jüngste oben', () => {
    const entries = potEntries(
      [
        expense('früh', '2026-03-01', '2026-03-01T08:00:00Z'),
        expense('spät', '2026-03-01', '2026-03-02T09:00:00Z'),
      ],
      [repayment('mitte', '2026-03-01', '2026-03-01T12:00:00Z')],
    )
    expect(entries.map((e) => e.id)).toEqual(['spät', 'mitte', 'früh'])
  })

  it('der Tag zählt vor der Anlage: nachgetragene ältere Ausgabe rutscht nach unten', () => {
    const entries = potEntries(
      [
        expense('nachgetragen', '2026-02-20', '2026-03-10T10:00:00Z'),
        expense('aktuell', '2026-03-01', '2026-03-01T10:00:00Z'),
      ],
      [],
    )
    expect(entries.map((e) => e.id)).toEqual(['aktuell', 'nachgetragen'])
  })

  it('hängt den Eintrag selbst an', () => {
    const e = expense('e1', '2026-03-01', '2026-03-01T10:00:00Z')
    expect(potEntries([e], [])[0]).toEqual({
      kind: 'expense',
      id: 'e1',
      day: '2026-03-01',
      createdAt: '2026-03-01T10:00:00Z',
      expense: e,
    })
  })
})
