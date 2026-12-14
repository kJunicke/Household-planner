import { describe, expect, it } from 'vitest'

import type { BringList, BringParticipant, BringShare, BringThing } from '@/types/Bring'
import { withCount } from '@/lib/bringRules'
import type { ListToolStores } from './listTools'
import type { ShoppingToolStore } from './shoppingTools'
import type { NotesToolStore } from './notesTools'
import type { TaskToolStores } from './taskTools'
import { assistantTools } from './tools'

/**
 * Zwei Mitbringlisten: „Grillen“ mit Salat (3 gebraucht, Sam bringt 1) und
 * Wasser (1 gebraucht, Kim bringt 1 und hat es schon), und „Silvester“, leer.
 * Es fragt Kim; Sam ist ein Gast. `fail` lässt jedes Schreiben scheitern,
 * `failShare` nur das Eintragen.
 */
function setup({ fail = false, failShare = false, guestLink = false } = {}) {
  const people = [
    { participant_id: 'kim', list_id: 'g', name: 'Kim', user_id: 'me' },
    { participant_id: 'sam', list_id: 'g', name: 'Sam', user_id: null },
  ] as BringParticipant[]
  const thing = (thing_id: string, name: string, need: number) =>
    ({ thing_id, list_id: 'g', name, need, note: '' }) as BringThing
  const share = (thing_id: string, participant_id: string, rest: Partial<BringShare> = {}) =>
    ({
      thing_id,
      participant_id,
      list_id: 'g',
      count: 1,
      note: '',
      got: false,
      ...rest,
    }) as BringShare

  const db = {
    lists: [
      { list_id: 'g', name: 'Grillen' },
      { list_id: 's', name: 'Silvester' },
    ] as BringList[],
    things: [thing('salat', 'Salat', 3), thing('wasser', 'Wasser', 1)],
    shares: [share('salat', 'sam', { note: 'vegan' }), share('wasser', 'kim', { got: true })],
  }
  const find = (id: string) => db.things.find((t) => t.thing_id === id)
  const mine = (t: BringThing) =>
    db.shares.find((s) => s.thing_id === t.thing_id && s.participant_id === 'kim')

  const bring = {
    get lists() {
      return db.lists
    },
    thingsOf: (listId: string) => db.things.filter((t) => t.list_id === listId),
    participantsOf: () =>
      people.map((p) => ({ id: p.participant_id, name: p.name, isMe: p.user_id === 'me' })),
    sharesOf: (t: BringThing) =>
      bring.participantsOf().flatMap((person) => {
        const s = db.shares.find((s) => s.thing_id === t.thing_id && s.participant_id === person.id)
        return s ? [{ person, count: s.count, note: s.note }] : []
      }),
    myShare: mine,
    createList: async (name: string) => {
      if (fail) return false
      const list = { list_id: `new-${name}`, name } as BringList
      db.lists.push(list)
      return list
    },
    renameList: async (listId: string, name: string) => {
      if (fail) return false
      db.lists = db.lists.map((l) => (l.list_id === listId ? { ...l, name } : l))
      return true
    },
    updateNotes: async (listId: string, notes: string) => {
      if (fail) return false
      db.lists = db.lists.map((l) => (l.list_id === listId ? { ...l, notes } : l))
      return true
    },
    deleteList: async (listId: string) => {
      if (fail) return false
      db.lists = db.lists.filter((l) => l.list_id !== listId)
      db.things = db.things.filter((t) => t.list_id !== listId)
      db.shares = db.shares.filter((s) => s.list_id !== listId)
      return true
    },
    addThing: async (listId: string, name: string, count: number) => {
      if (fail) return false
      const there = db.things.find(
        (t) => t.list_id === listId && t.name.toLowerCase() === name.toLowerCase(),
      )
      if (there) return bring.updateThing(there, { need: there.need + count })
      db.things.push({ ...thing(`new-${name}`, name, count), list_id: listId })
      return true
    },
    updateThing: async (t: BringThing, patch: Partial<BringThing>) => {
      if (fail || !find(t.thing_id)) return false
      db.things = db.things.map((x) => (x.thing_id === t.thing_id ? { ...x, ...patch } : x))
      return true
    },
    deleteThing: async (t: BringThing) => {
      if (fail) return false
      db.things = db.things.filter((x) => x.thing_id !== t.thing_id)
      db.shares = db.shares.filter((s) => s.thing_id !== t.thing_id)
      return true
    },
    shareOf: (t: BringThing, participantId: string) =>
      db.shares.find((s) => s.thing_id === t.thing_id && s.participant_id === participantId),
    updateShare: async (t: BringThing, participantId: string, patch: Partial<BringShare>) => {
      if (fail || failShare || !find(t.thing_id)) return false
      const before =
        bring.shareOf(t, participantId) ?? share(t.thing_id, participantId, { count: 0 })
      db.shares = [...db.shares.filter((s) => s !== before), { ...before, ...patch }]
      return true
    },
    updateMyShare: (t: BringThing, patch: Partial<BringShare>) =>
      bring.updateShare(t, 'kim', patch),
    bumpMyCount: (t: BringThing, by: number) =>
      bring.updateMyShare(t, withCount(mine(t), (mine(t)?.count ?? 0) + by)),
    snapshot: (listId: string) => ({
      list: db.lists.find((l) => l.list_id === listId)!,
      participants: people.filter((p) => p.list_id === listId),
      things: db.things.filter((t) => t.list_id === listId),
      shares: db.shares.filter((s) => s.list_id === listId),
    }),
    // Wie der echte Store: mit der Liste verschwinden Gäste, samt ihrem Teil.
    restore: async (s: { list?: BringList; things: BringThing[]; shares: BringShare[] }) => {
      if (fail) return false
      if (s.list) db.lists.push(s.list)
      db.things.push(...s.things)
      db.shares.push(...s.shares.filter((x) => !s.list || x.participant_id !== 'sam'))
      return true
    },
  }
  const guestLinks = {
    shares: [] as { target_id: string }[],
    load: async () => {
      if (guestLink) guestLinks.shares = [{ target_id: 'g' }]
    },
  }
  const empty = { lists: [], items: [], categories: [], loadLists() {}, loadCategories() {} }
  const registry = assistantTools({
    shopping: { lists: [], items: [] } as unknown as ShoppingToolStore,
    lists: {
      shopping: empty,
      packing: empty,
      todo: empty,
      bring,
      guestLinks,
    } as unknown as ListToolStores,
    notes: { notes: [] } as unknown as NotesToolStore,
    tasks: {} as TaskToolStores,
    goToPage: () => {},
    currentUserId: () => 'me',
  })
  /** Wer wie viel von einer Sache mitbringt. */
  const brings = (thingId: string) =>
    Object.fromEntries(
      db.shares.filter((s) => s.thing_id === thingId).map((s) => [s.participant_id, s.count]),
    )
  return { db, find, brings, mine: (id: string) => mine(find(id)!), run: registry.execute }
}

const GRILLEN = { area: 'bring', listId: 'g' }

describe('add_bring_things', () => {
  it('signs up the person who asks for a new thing, and can be taken back', async () => {
    const { find, brings, mine, run } = setup()
    const outcome = await run('add_bring_things', {
      list_id: 'g',
      things: [{ name: 'Cola', quantity: 2, i_bring: true, note: 'ohne Zucker' }],
    })
    expect(find('new-Cola')).toMatchObject({ need: 2, note: '' })
    expect(brings('new-Cola')).toEqual({ kim: 2 })
    expect(mine('new-Cola')!.note).toBe('ohne Zucker')
    expect(outcome.changes!.map((c) => c.summary)).toEqual([
      '✓ eingetragen: 2× Cola, ohne Zucker (Grillen)',
    ])
    expect(outcome.changed).toEqual([{ id: 'new-Cola', page: GRILLEN }])
    expect(outcome.result).toContain('new-Cola')

    expect(await outcome.undo!()).toBe(true)
    expect(find('new-Cola')).toBeUndefined()
  })

  it('puts on the list what is still missing, without signing anyone up', async () => {
    const { find, brings, run } = setup()
    const outcome = await run('add_bring_things', {
      list_id: 'g',
      things: [{ name: 'Grillkohle', note: 'große Säcke' }],
    })
    expect(find('new-Grillkohle')).toMatchObject({ need: 1, note: 'große Säcke' })
    expect(brings('new-Grillkohle')).toEqual({})
    expect(outcome.summary).toBe('✓ fehlt noch: Grillkohle, große Säcke (Grillen)')
  })

  it('a thing that is already there gets the amount on top, like by hand', async () => {
    const { db, find, brings, run } = setup()
    const before = structuredClone(db)
    const outcome = await run('add_bring_things', {
      list_id: 'g',
      things: [
        { name: 'salat', quantity: 2 },
        { name: 'wasser', quantity: 2, i_bring: true },
      ],
    })
    expect(find('salat')!.need).toBe(5)
    expect(find('wasser')!.need).toBe(1)
    expect(brings('wasser')).toEqual({ kim: 3 })

    expect(await outcome.undo!()).toBe(true)
    expect(db).toEqual(before)
  })

  it('taking back a new thing keeps it when others have signed up for it since', async () => {
    const { db, find, brings, run } = setup()
    const outcome = await run('add_bring_things', {
      list_id: 'g',
      things: [{ name: 'Cola', i_bring: true }, { name: 'Eis' }],
    })
    const sam = db.shares.find((s) => s.participant_id === 'sam')!
    db.shares.push({ ...sam, thing_id: 'new-Cola' }, { ...sam, thing_id: 'new-Eis' })

    expect(await outcome.changes![0]!.undo()).toBe(true)
    expect(brings('new-Cola')).toEqual({ sam: 1, kim: 0 })
    // Hier gibt es nichts Eigenes zurückzunehmen.
    expect(await outcome.changes![1]!.undo()).toBe(false)
    expect(find('new-Eis')).toBeDefined()
    expect(brings('new-Eis')).toEqual({ sam: 1 })
  })

  it('a new thing whose sign-up fails is reported as still missing, and can be taken back', async () => {
    const { find, run } = setup({ failShare: true })
    const outcome = await run('add_bring_things', {
      list_id: 'g',
      things: [{ name: 'Cola', quantity: 2, i_bring: true }],
    })
    expect(outcome.summary).toBe('✓ fehlt noch: 2× Cola (Grillen)')
    expect(outcome.result).toContain('Fehlgeschlagen: den Nutzer bei Cola eintragen')

    expect(await outcome.undo!()).toBe(true)
    expect(find('new-Cola')).toBeUndefined()
  })

  it('signs up another participant for a new thing, and taking it back removes the thing', async () => {
    const { db, brings, run } = setup()
    const outcome = await run('add_bring_things', {
      list_id: 'g',
      things: [{ name: 'Brot', brought_by: 'Sam', note: 'Sauerteig' }],
    })
    expect(brings('new-Brot')).toEqual({ sam: 1 })
    expect(db.shares.find((s) => s.thing_id === 'new-Brot')!.note).toBe('Sauerteig')
    expect(outcome.summary).toBe('✓ eingetragen für Sam: Brot, Sauerteig (Grillen)')

    expect(await outcome.changes![0]!.undo()).toBe(true)
    expect(db.things.map((t) => t.name)).toEqual(['Salat', 'Wasser'])
  })

  it('rejects an unknown list and reports what could not be saved', async () => {
    const unknown = await setup().run('add_bring_things', { list_id: 'x', things: [{ name: 'A' }] })
    expect(unknown).toMatchObject({ isError: true, result: expect.stringContaining('x') })
    const failed = await setup({ fail: true }).run('add_bring_things', {
      list_id: 'g',
      things: [{ name: 'Cola', i_bring: true }],
    })
    expect(failed.isError).toBe(true)
    expect(failed.result).toContain('Cola')
    expect(failed.changes).toBeUndefined()
  })
})

describe('set_bring_shares', () => {
  it('changes how much the person who asks brings, and her note, and nobody else’s part', async () => {
    const { db, brings, mine, run } = setup()
    const before = structuredClone(db)
    const outcome = await run('set_bring_shares', {
      things: [
        { thing_id: 'salat', count: 2, note: 'mit Feta' },
        { thing_id: 'wasser', count: 3 },
      ],
    })
    expect(brings('salat')).toEqual({ sam: 1, kim: 2 })
    expect(mine('salat')!.note).toBe('mit Feta')
    // Das Mehr ist noch nicht besorgt.
    expect(mine('wasser')).toMatchObject({ count: 3, got: false })
    expect(outcome.changes!.map((c) => c.summary)).toEqual([
      '✓ eingetragen: 2× Salat, mit Feta (Grillen)',
      '✓ eingetragen: 3× Wasser (Grillen)',
    ])

    expect(await outcome.changes![1]!.undo()).toBe(true)
    expect(mine('wasser')).toMatchObject({ count: 1, got: true })
    expect(brings('salat')).toEqual({ sam: 1, kim: 2 })
    expect(await outcome.changes![0]!.undo()).toBe(true)
    expect(brings('salat')).toEqual({ sam: 1, kim: 0 })
    expect(db.things).toEqual(before.things)
  })

  it('with 0 the person who asks brings nothing of it any more', async () => {
    const { brings, run } = setup()
    const outcome = await run('set_bring_shares', { things: [{ thing_id: 'wasser', count: 0 }] })
    expect(brings('wasser')).toEqual({ kim: 0 })
    expect(outcome.summary).toBe('✓ ausgetragen: Wasser (Grillen)')
  })

  it('changes only the note when no amount is given, and needs a part to note it on', async () => {
    const { brings, mine, run } = setup()
    await run('set_bring_shares', { things: [{ thing_id: 'wasser', note: 'still' }] })
    expect(mine('wasser')).toMatchObject({ count: 1, note: 'still', got: true })
    const none = await run('set_bring_shares', {
      things: [{ thing_id: 'salat', note: 'scharf' }],
    })
    expect(none.isError).toBe(true)
    expect(none.summary).toBeUndefined()
    expect(brings('salat')).toEqual({ sam: 1 })
  })

  it('tells Claude, not the user, when it already stands like that', async () => {
    const { run } = setup()
    const outcome = await run('set_bring_shares', { things: [{ thing_id: 'wasser', count: 1 }] })
    expect(outcome.result).toContain('Wasser: steht schon so da')
    expect(outcome.summary).toBeUndefined()
    expect(outcome.changes).toBeUndefined()
  })

  it('changes another participant’s part and note too, on trust, and can be taken back', async () => {
    const { db, brings, run } = setup()
    const outcome = await run('set_bring_shares', {
      things: [{ thing_id: 'salat', person: 'sam', count: 2, note: 'Gurke, Tomate' }],
    })
    expect(brings('salat')).toEqual({ sam: 2 })
    expect(db.shares.find((s) => s.participant_id === 'sam')!.note).toBe('Gurke, Tomate')
    expect(outcome.summary).toBe('✓ eingetragen für Sam: 2× Salat, Gurke, Tomate (Grillen)')

    expect(await outcome.changes![0]!.undo()).toBe(true)
    expect(db.shares.find((s) => s.participant_id === 'sam')).toMatchObject({
      count: 1,
      note: 'vegan',
    })
  })

  it('names the participants when the person is not on the list', async () => {
    const { brings, run } = setup()
    const outcome = await run('set_bring_shares', {
      things: [{ thing_id: 'salat', person: 'Tilman', count: 1 }],
    })
    expect(outcome).toMatchObject({ isError: true, result: expect.stringContaining('Kim, Sam') })
    expect(brings('salat')).toEqual({ sam: 1 })
  })

  it('names ids it does not know', async () => {
    const outcome = await setup().run('set_bring_shares', {
      things: [{ thing_id: 'nope', count: 1 }],
    })
    expect(outcome).toMatchObject({ isError: true, result: expect.stringContaining('nope') })
  })
})

describe('check_my_bring_things', () => {
  it('ticks off what the person who asks brings, and can be taken back', async () => {
    const { mine, run } = setup()
    const opened = await run('check_my_bring_things', { thing_ids: ['wasser'], got: false })
    expect(mine('wasser')!.got).toBe(false)
    expect(opened.summary).toBe('✓ wieder offen: Wasser (Mein Einkauf, Grillen)')
    const checked = await run('check_my_bring_things', { thing_ids: ['wasser'] })
    expect(mine('wasser')!.got).toBe(true)
    expect(checked.summary).toBe('✓ besorgt: Wasser (Mein Einkauf, Grillen)')
    expect(await checked.undo!()).toBe(true)
    expect(mine('wasser')!.got).toBe(false)
  })

  it('leaves alone what is ticked off already, so that no undo unticks it', async () => {
    const { mine, run } = setup()
    const outcome = await run('check_my_bring_things', { thing_ids: ['wasser'] })
    expect(outcome.result).toContain('Wasser: steht schon so da')
    expect(outcome.undo).toBeUndefined()
    expect(mine('wasser')!.got).toBe(true)
  })

  it('cannot tick off what only others bring', async () => {
    const { db, run } = setup()
    const before = structuredClone(db)
    const outcome = await run('check_my_bring_things', { thing_ids: ['salat'] })
    expect(outcome.isError).toBe(true)
    expect(db).toEqual(before)
  })
})

describe('update_bring_things', () => {
  it('changes name, needed amount and the note for everyone, and can be taken back', async () => {
    const { db, find, run } = setup()
    const before = structuredClone(db)
    const outcome = await run('update_bring_things', {
      things: [{ thing_id: 'salat', name: 'Nudelsalat', need: 4, note: 'ohne Mayo' }],
    })
    expect(find('salat')).toMatchObject({ name: 'Nudelsalat', need: 4, note: 'ohne Mayo' })
    expect(outcome.summary).toBe(
      '✓ geändert: Salat → „Nudelsalat“, 4 gebraucht, Notiz „ohne Mayo“ (Grillen)',
    )
    expect(outcome.changed).toEqual([{ id: 'salat', page: GRILLEN }])
    expect(await outcome.undo!()).toBe(true)
    expect(db).toEqual(before)
  })

  it('says so when a field is missing or nothing can be saved', async () => {
    const { run } = setup({ fail: true })
    expect((await run('update_bring_things', { things: [{ thing_id: 'salat' }] })).isError).toBe(
      true,
    )
    const failed = await run('update_bring_things', { things: [{ thing_id: 'salat', need: 9 }] })
    expect(failed).toMatchObject({ isError: true, result: expect.stringContaining('Salat') })
  })
})

describe('delete_bring_things', () => {
  it('deletes only after the card, which names who else signed up, and brings all of it back', async () => {
    const { db, find, brings, run } = setup()
    const outcome = await run('delete_bring_things', { thing_ids: ['salat', 'wasser'] })
    expect(outcome).toEqual({
      result: 'Wartet auf die Bestätigung des Nutzers.',
      deleteCard: expect.anything(),
    })
    expect(outcome.deleteCard!.what).toBe('Salat (zugesagt von Sam), Wasser (Grillen)')
    expect(db.things).toHaveLength(2)

    const deleted = await outcome.deleteCard!.confirm()
    expect(db.things).toEqual([])
    expect(deleted.changes!.map((c) => c.summary)).toEqual([
      '✓ gelöscht: Salat (Grillen)',
      '✓ gelöscht: Wasser (Grillen)',
    ])
    expect(deleted.changed![0]).toEqual({ id: 'salat', page: GRILLEN, removed: true })

    expect(await deleted.changes![0]!.undo()).toBe(true)
    expect(find('salat')!.need).toBe(3)
    expect(brings('salat')).toEqual({ sam: 1 })
    expect(find('wasser')).toBeUndefined()
  })
})

describe('read_bring_list', () => {
  it('answers what is still missing and who brings what, and changes nothing', async () => {
    const { db, run } = setup()
    const before = structuredClone(db)
    const outcome = await run('read_bring_list', { list_id: 'g' })
    expect(outcome.result).toBe(
      [
        'Mitbringliste „Grillen“ (id g)',
        'Teilnehmer: Kim (der Nutzer, der fragt), Sam',
        'Fehlt noch:',
        '- Salat: 1 von 3 zugesagt; Sam: 1 (Notiz: vegan) (id salat)',
        'Vollständig:',
        '- Wasser: 1 von 1 zugesagt; der Nutzer selbst: 1 (schon besorgt) (id wasser)',
      ].join('\n'),
    )
    expect(outcome.changes).toBeUndefined()
    expect(db).toEqual(before)
  })

  it('shows the note for everyone, and says when nothing is on the list', async () => {
    const { find, run } = setup()
    find('salat')!.note = 'ohne Nüsse'
    expect((await run('read_bring_list', { list_id: 'g' })).result).toContain(
      '1 von 3 zugesagt; Notiz für alle: ohne Nüsse; Sam: 1',
    )
    expect((await run('read_bring_list', { list_id: 's' })).result).toContain('Fehlt noch: nichts')
    expect((await run('read_bring_list', { list_id: 'x' })).isError).toBe(true)
  })
})

describe('whole bring lists', () => {
  it('are created and renamed like the other lists, and both can be taken back', async () => {
    const { db, run } = setup()
    const created = await run('create_list', { kind: 'mitbringliste', name: 'Brunch' })
    expect(db.lists.map((l) => l.name)).toEqual(['Grillen', 'Silvester', 'Brunch'])
    expect(created.summary).toBe('✓ neue Mitbringliste: Brunch')
    expect(created.changed).toEqual([
      { id: 'new-Brunch', page: { area: 'bring', listId: 'new-Brunch' } },
    ])
    expect(await created.undo!()).toBe(true)

    const renamed = await run('rename_list', { list_id: 'g', name: 'Sommerfest' })
    expect(db.lists.map((l) => l.name)).toEqual(['Sommerfest', 'Silvester'])
    expect(renamed.changed).toEqual([{ id: 'g', page: GRILLEN }])
    expect(await renamed.undo!()).toBe(true)
    expect(db.lists.map((l) => l.name)).toEqual(['Grillen', 'Silvester'])
  })

  it('have notes, which can be read, added to and taken back', async () => {
    const { run } = setup()
    const read = async () => (await run('read_bring_list', { list_id: 'g' })).result
    expect(await read()).not.toContain('Notiz zur Liste')
    await run('set_list_note', { list_id: 'g', note: 'Ab 18 Uhr' })

    const added = await run('set_list_note', { list_id: 'g', note: 'Ab 18 Uhr, Hofweg 3' })
    expect(await read()).toContain('Notiz zur Liste: Ab 18 Uhr, Hofweg 3\n')
    expect(added.summary).toBe('✓ Notiz zur Liste Grillen')
    expect(added.changed).toEqual([{ id: 'g', page: GRILLEN }])
    expect(await added.undo!()).toBe(true)
    expect(await read()).toContain('Notiz zur Liste: Ab 18 Uhr\n')
  })

  it('are deleted only after the card, which names what an undo does not bring back', async () => {
    const { db, brings, run } = setup({ guestLink: true })
    const outcome = await run('delete_bring_list', { list_id: 'g' })
    expect(outcome).toEqual({
      result: 'Wartet auf die Bestätigung des Nutzers.',
      deleteCard: expect.anything(),
    })
    expect(outcome.deleteCard!.what).toBe(
      'Mitbringliste „Grillen“ mit 2 Sachen; mit Rückgängig kommt nicht zurück, was Gäste ' +
        'zugesagt haben (Sam); ihr Gastlink endet und kommt mit Rückgängig nicht zurück',
    )
    expect(db.lists).toHaveLength(2)

    const deleted = await outcome.deleteCard!.confirm()
    expect(db.lists.map((l) => l.name)).toEqual(['Silvester'])
    expect(await deleted.undo!()).toBe(true)
    expect(db.lists.map((l) => l.name)).toContain('Grillen')
    expect(brings('wasser')).toEqual({ kim: 1 })
  })
})
