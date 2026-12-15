import { describe, expect, it } from 'vitest'

import { QUEST_MONSTERS } from './dailyQuests'
import { MONSTER_ART } from './questMonsterArt'

describe('MONSTER_ART', () => {
  it('jedes Monster des Tages hat eine Zeichnung unter seiner `id`', () => {
    for (const monster of QUEST_MONSTERS) expect(MONSTER_ART[monster.id]).toBeDefined()
  })

  it('der Rückfall für eine unbekannte `id` ist da', () => {
    expect(MONSTER_ART.kruemel).toBeDefined()
  })
})
