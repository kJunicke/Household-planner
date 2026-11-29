import { describe, expect, it } from 'vitest'
import { DAILY_QUESTS, questBookingTitle, questDoneToday } from './dailyQuests'

const quest = DAILY_QUESTS[0]!
const title = questBookingTitle(quest)
const now = new Date(2026, 10, 29, 18, 0)
const at = (day: number, hour: number) => new Date(2026, 10, day, hour, 0).toISOString()
const done = (user_id: string, completed_at: string, bookedTitle = title) => ({
  user_id,
  completed_at,
  tasks: { title: bookedTitle },
})

describe('daily quests', () => {
  it('starts with ten minutes of tidying, worth one bonus point', () => {
    expect(quest.title).toBe('10 Minuten aufräumen')
    expect(quest.points).toBe(1)
  })

  it('is done for the person who booked it today', () => {
    expect(questDoneToday([done('kilian', at(29, 9))], quest, 'kilian', now)).toBe(true)
  })

  // Persönlich: erledigt es einer, bleibt es für den anderen offen.
  it('stays open for everyone else in the household', () => {
    expect(questDoneToday([done('kilian', at(29, 9))], quest, 'partner', now)).toBe(false)
  })

  it('opens again the next day', () => {
    expect(questDoneToday([done('kilian', at(28, 23))], quest, 'kilian', now)).toBe(false)
  })

  it('does not count other completions of that person', () => {
    expect(questDoneToday([done('kilian', at(29, 9), 'Bad putzen')], quest, 'kilian', now)).toBe(
      false,
    )
  })

  it('tolerates completions without a loaded task', () => {
    expect(
      questDoneToday(
        [{ user_id: 'kilian', completed_at: at(29, 9), tasks: null }],
        quest,
        'kilian',
        now,
      ),
    ).toBe(false)
  })
})
