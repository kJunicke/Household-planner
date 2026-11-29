import { describe, expect, it } from 'vitest'
import {
  DAILY_QUESTS,
  QUEST_MONSTERS,
  monsterOfDay,
  questBookingTitle,
  questDoneToday,
} from './dailyQuests'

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
  // Sonst 2 Punkte; als Quest einmal am Tag einer mehr.
  it('starts with ten minutes of tidying, worth three points with one bonus', () => {
    expect(quest.title).toBe('10 Minuten aufräumen')
    expect(quest.points).toBe(3)
    expect(quest.bonus).toBe(1)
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

const day = (offset: number, hour = 12) => new Date(2026, 10, 29 + offset, hour, 0)

describe('monster of the day', () => {
  it('has seven monsters, each with its own story', () => {
    expect(QUEST_MONSTERS).toHaveLength(7)
    expect(new Set(QUEST_MONSTERS.map((m) => m.id)).size).toBe(7)
    expect(new Set(QUEST_MONSTERS.map((m) => m.story)).size).toBe(7)
  })

  it('keeps the same monster all day long', () => {
    expect(monsterOfDay(day(0, 0)).id).toBe(monsterOfDay(day(0, 23)).id)
  })

  it('brings a different monster than yesterday, over months', () => {
    for (let i = 1; i < 400; i++) {
      expect(monsterOfDay(day(i)).id).not.toBe(monsterOfDay(day(i - 1)).id)
    }
  })

  it('shows all seven monsters within two weeks', () => {
    // Ein Block sind sieben Tage am Stück; irgendwo in vierzehn Tagen liegt einer ganz.
    const seen = new Set<string>()
    for (let i = 0; i < 14; i++) seen.add(monsterOfDay(day(i)).id)
    expect(seen.size).toBe(7)
  })

  it('does not always run in the same order', () => {
    const weeks = new Set<string>()
    for (let w = 0; w < 6; w++) {
      weeks.add(Array.from({ length: 7 }, (_, i) => monsterOfDay(day(w * 7 + i)).id).join(','))
    }
    expect(weeks.size).toBeGreaterThan(1)
  })
})
