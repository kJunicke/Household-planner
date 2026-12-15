/**
 * Ausgaben und Rückzahlungen eines Topfs als **eine** Liste, wie die
 * Topf-Ansicht sie zeigt (`components/pot/PotEntryList.vue`).
 */
import type { PotExpense, PotRepayment } from '@/types/Pot'

export type PotEntry =
  | { kind: 'expense'; id: string; day: string; createdAt: string; expense: PotExpense }
  | { kind: 'repayment'; id: string; day: string; createdAt: string; repayment: PotRepayment }

/**
 * Neueste zuerst: nach Tag (`spent_on` bzw. `paid_on`, absteigend), am selben
 * Tag nach Anlagezeitpunkt, jüngster oben.
 */
export const potEntries = (
  expenses: readonly PotExpense[],
  repayments: readonly PotRepayment[],
): PotEntry[] => {
  const expenseEntries = expenses.map(
    (expense): PotEntry => ({
      kind: 'expense',
      id: expense.expense_id,
      day: expense.spent_on,
      createdAt: expense.created_at,
      expense,
    }),
  )
  const repaymentEntries = repayments.map(
    (repayment): PotEntry => ({
      kind: 'repayment',
      id: repayment.repayment_id,
      day: repayment.paid_on,
      createdAt: repayment.created_at,
      repayment,
    }),
  )
  return [...expenseEntries, ...repaymentEntries].sort(
    (a, b) => b.day.localeCompare(a.day) || Date.parse(b.createdAt) - Date.parse(a.createdAt),
  )
}
