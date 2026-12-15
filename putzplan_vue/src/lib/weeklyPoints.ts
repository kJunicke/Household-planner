import type { CompletionWithEffort, HouseholdMember, WeeklyContribution } from '@/types/households'
import { DEFAULT_MEMBER_COLOR } from './memberColors'

/** Wöchentliche Punkte pro User, aus bestätigten und optimistischen Erledigungen. */
export function weeklyPointsByUser(
  completions: readonly CompletionWithEffort[],
): Map<string, number> {
  const pointsMap = new Map<string, number>()

  completions.forEach((completion: CompletionWithEffort) => {
    // Priorisiere effort_override, dann task.effort, Fallback 1
    const taskEffort = completion.tasks?.effort ?? 1
    const effort = completion.effort_override ?? taskEffort
    const current = pointsMap.get(completion.user_id) || 0
    pointsMap.set(completion.user_id, current + effort)
  })

  return pointsMap
}

/**
 * Beiträge zum gemeinsamen Wochenziel — die Datengrundlage der Statusleiste.
 *
 * **Keine Rangliste.** Die Reihenfolge ist die der Mitgliederliste und hängt
 * nie an der Punktzahl; es gibt keinen Rang und keine Sortierung.
 *
 * Aufgebaut wird über `householdMembers`, NICHT über die Completions: wer die
 * Segmente aus den Erledigungen ableitet, verliert genau das Mitglied, das
 * diese Woche noch nichts getan hat — und niemandem fällt es auf, solange
 * alle fleißig sind. Jedes Mitglied erscheint, notfalls mit 0.
 */
export function weeklyContributions(
  members: readonly HouseholdMember[],
  points: ReadonlyMap<string, number>,
): WeeklyContribution[] {
  return members.map((member) => ({
    userId: member.user_id,
    name: member.display_name || 'Unbekannt',
    color: member.user_color || DEFAULT_MEMBER_COLOR,
    points: points.get(member.user_id) || 0,
  }))
}
