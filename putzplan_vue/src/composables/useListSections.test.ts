import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useListSections } from './useListSections'

interface Group {
  key: string
  category: string | null
  items: { name: string }[]
  done: number
}

const group = (key: string, names: string[] = [], done = 0): Group => ({
  key,
  category: key === '__none' ? null : key,
  items: names.map((name) => ({ name })),
  done,
})

const setup = (clearDraft: 'before-add' | 'after-add' = 'before-add') => {
  const groups = ref<Group[]>([group('obst', ['Apfel']), group('leer')])
  const known = ref([{ name: 'Apfel' }, { name: 'Ananas' }, { name: 'Aprikose' }])
  const added: { key: string; name: string; qty: number; draftDuringAdd: string }[] = []
  let finishAdd: () => void = () => {}
  const sections = useListSections<Group>({
    groups: () => groups.value,
    isEmpty: (g) => g.items.length === 0,
    openByDefault: (g) => g.items.length > 0,
    addOpenByDefault: (g) => g.done === 0,
    knownItems: () => known.value,
    addItem: (g, name, qty) => {
      added.push({ key: g.key, name, qty, draftDuringAdd: sections.addDraft.value[g.key] ?? '' })
      return new Promise<void>((resolve) => (finishAdd = resolve))
    },
    clearDraft,
  })
  return { groups, sections, added, finish: () => finishAdd() }
}

describe('useListSections', () => {
  it('öffnet Sektionen nach der Vorgabe, bis von Hand umgeklappt wird', () => {
    const { groups, sections } = setup()
    const [obst, leer] = groups.value
    expect(sections.isSectionOpen(obst!)).toBe(true)
    expect(sections.isSectionOpen(leer!)).toBe(false)
    sections.onCatHeaderClick(obst!)
    expect(sections.isSectionOpen(obst!)).toBe(false)
  })

  it('dämpft leere Kategorien; ein Tipp entdämpft, klappt auf und öffnet die Add-Zeile', () => {
    const { groups, sections } = setup()
    const leer = { ...groups.value[1]!, done: 1 }
    expect(sections.isCategoryDamped(leer)).toBe(true)
    expect(sections.isAddOpen(leer)).toBe(false)
    sections.onCatHeaderClick(leer)
    expect(sections.isCategoryDamped(leer)).toBe(false)
    expect(sections.isSectionOpen(leer)).toBe(true)
    expect(sections.isAddOpen(leer)).toBe(true)
    // Ein zweiter Tipp klappt nur noch gewöhnlich zu.
    sections.onCatHeaderClick(leer)
    expect(sections.isSectionOpen(leer)).toBe(false)
    expect(sections.isCategoryDamped(leer)).toBe(false)
  })

  it('vergisst den Tipp, sobald die Kategorie wieder etwas trägt', async () => {
    const { groups, sections } = setup()
    sections.onCatHeaderClick(groups.value[1]!)
    expect(sections.isCategoryDamped(groups.value[1]!)).toBe(false)
    groups.value = [groups.value[0]!, group('leer', ['Birne'])]
    await nextTick()
    groups.value = [groups.value[0]!, group('leer')]
    await nextTick()
    expect(sections.isCategoryDamped(groups.value[1]!)).toBe(true)
  })

  it('holt die Add-Zeile mit dem Plus zurück und klappt dabei auf', () => {
    const { sections } = setup()
    const fertig = group('fertig', ['Brot'], 1)
    sections.sectionOverride.value.set('fertig', false)
    expect(sections.isAddOpen(fertig)).toBe(false)
    sections.openAddLine(fertig)
    expect(sections.isAddOpen(fertig)).toBe(true)
    expect(sections.isSectionOpen(fertig)).toBe(true)
  })

  it('schlägt Namen vor, ohne die der eigenen Kategorie', () => {
    const { groups, sections } = setup()
    sections.addDraft.value.obst = 'a'
    expect(sections.suggestionsFor(groups.value[0]!)).toEqual(['Ananas', 'Aprikose'])
    expect(sections.suggestionsFor(groups.value[1]!)).toEqual([])
  })

  it('klemmt die Menge beim Schließen des Mengenfelds auf eine ganze Zahl ab 1', () => {
    const { sections } = setup()
    sections.openQtyField('obst')
    expect(sections.addQty.value.obst).toBe(1)
    expect(sections.qtyFieldOpen.value.has('obst')).toBe(true)
    sections.addQty.value.obst = 2.7
    sections.closeQtyField('obst')
    expect(sections.addQty.value.obst).toBe(2)
    expect(sections.qtyFieldOpen.value.has('obst')).toBe(false)
  })

  it('leert das Feld vor dem Speichern, wenn so eingestellt (Einkauf)', async () => {
    const { groups, sections, added, finish } = setup('before-add')
    sections.addDraft.value.obst = '  Birne '
    sections.addQty.value.obst = 3
    const done = sections.handleSectionAdd(groups.value[0]!)
    expect(added).toEqual([{ key: 'obst', name: 'Birne', qty: 3, draftDuringAdd: '' }])
    expect(sections.addQty.value.obst).toBe(1)
    finish()
    await done
    expect(sections.addDraft.value.obst).toBe('')
  })

  it('leert das Feld erst nach dem Speichern, wenn so eingestellt (Checkliste)', async () => {
    const { groups, sections, added, finish } = setup('after-add')
    sections.addDraft.value.obst = 'Birne'
    sections.addQty.value.obst = 2
    sections.openQtyField('obst')
    const done = sections.handleSectionAdd(groups.value[0]!)
    expect(added[0]!.draftDuringAdd).toBe('Birne')
    expect(sections.qtyFieldOpen.value.has('obst')).toBe(true)
    finish()
    await done
    expect(sections.addDraft.value.obst).toBe('')
    expect(sections.addQty.value.obst).toBe(1)
    expect(sections.qtyFieldOpen.value.has('obst')).toBe(false)
  })

  it('legt bei leerem Entwurf nichts an', async () => {
    const { groups, sections, added } = setup()
    sections.addDraft.value.obst = '   '
    await sections.handleSectionAdd(groups.value[0]!)
    expect(added).toEqual([])
  })

  it('ein Vorschlag schließt die Vorschläge und legt sofort an', () => {
    const { groups, sections, added } = setup()
    sections.onAddFocus('obst')
    sections.selectSuggestion(groups.value[0]!, 'Ananas')
    expect(sections.suggestFocusKey.value).toBe(null)
    expect(added.map((a) => a.name)).toEqual(['Ananas'])
  })

  it('schließt die Vorschläge 200 ms nach dem Verlassen des Felds', () => {
    vi.useFakeTimers()
    try {
      const { sections } = setup()
      sections.onAddFocus('obst')
      sections.onAddBlur()
      vi.advanceTimersByTime(199)
      expect(sections.suggestFocusKey.value).toBe('obst')
      vi.advanceTimersByTime(1)
      expect(sections.suggestFocusKey.value).toBe(null)
    } finally {
      vi.useRealTimers()
    }
  })

  it('reset räumt den ganzen Sitzungszustand ab', () => {
    const { groups, sections } = setup()
    sections.addDraft.value.obst = 'x'
    sections.openQtyField('obst')
    sections.openAddLine(groups.value[0]!)
    sections.onCatHeaderClick(groups.value[1]!)
    sections.onAddFocus('obst')
    sections.reset()
    expect(sections.addDraft.value).toEqual({})
    expect(sections.addQty.value).toEqual({})
    expect(sections.qtyFieldOpen.value.size).toBe(0)
    expect(sections.sectionOverride.value.size).toBe(0)
    expect(sections.suggestFocusKey.value).toBe(null)
    expect(sections.isCategoryDamped(groups.value[1]!)).toBe(true)
    expect(sections.isAddOpen({ ...groups.value[0]!, done: 1 })).toBe(false)
  })
})
