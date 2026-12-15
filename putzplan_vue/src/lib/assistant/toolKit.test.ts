import { describe, expect, it } from 'vitest'

import { askToDelete, error, idList, oneChange } from './toolKit'

describe('the tool kit', () => {
  it('an error is the text for Claude, marked as an error', () => {
    expect(error('Unbekannte list_id x')).toEqual({ result: 'Unbekannte list_id x', isError: true })
  })

  it('one change: its line, its undo, where the app leads and the change itself', async () => {
    const steps: string[] = []
    const change = {
      summary: '✓ neue Notiz: Handwerker',
      undo: async () => {
        steps.push('undo')
        return true
      },
    }
    const outcome = oneChange('Notiz neu angelegt (id n1).', change, {
      id: 'n1',
      page: { area: 'notes' },
    })
    expect(outcome).toEqual({
      result: 'Notiz neu angelegt (id n1).',
      summary: '✓ neue Notiz: Handwerker',
      undo: expect.any(Function),
      changed: [{ id: 'n1', page: { area: 'notes' } }],
      changes: [change],
    })
    expect(await outcome.undo!()).toBe(true)
    expect(steps).toEqual(['undo'])
  })

  it('asking to delete tells Claude only that the user decides, and holds the card', async () => {
    const confirm = async () => ({ result: 'Gelöscht: Zucker.' })
    const outcome = askToDelete('Zucker (Einkauf)', confirm)
    expect(outcome).toEqual({
      result: 'Wartet auf die Bestätigung des Nutzers.',
      deleteCard: { what: 'Zucker (Einkauf)', confirm },
    })
  })

  it('reads a list of IDs as texts, and none when it is missing or not a list', () => {
    expect(idList(['a', 2])).toEqual(['a', '2'])
    expect(idList(undefined)).toEqual([])
    expect(idList('a')).toEqual([])
  })
})
