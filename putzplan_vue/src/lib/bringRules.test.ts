import { describe, expect, it } from 'vitest'

import { coverage, myShopping, sameThing, sortThings, withCount } from './bringRules'

describe('coverage', () => {
  const pledges = (...counts: number[]) => counts.map((count) => ({ count }))

  it('zählt zusammen, was alle mitbringen', () => {
    expect(coverage({ need: 12 }, pledges(5, 3))).toEqual({ total: 8, complete: false })
  })

  it('ist vollständig, sobald die Zusagen die gebrauchte Menge erreichen oder übertreffen', () => {
    expect(coverage({ need: 12 }, pledges(8, 4)).complete).toBe(true)
    expect(coverage({ need: 1 }, pledges(3)).complete).toBe(true)
  })

  it('ist ohne Zusagen nicht vollständig', () => {
    expect(coverage({ need: 1 }, []).complete).toBe(false)
  })
})

describe('sameThing', () => {
  const things = [{ name: 'Würstchen' }, { name: 'Salat' }]

  it('findet eine Sache, die schon auf der Liste steht, Groß-/Kleinschreibung und Rand egal', () => {
    expect(sameThing(things, '  würstchen ')).toBe(things[0])
  })

  it('hält verschiedene Namen auseinander', () => {
    expect(sameThing(things, 'Salatschüssel')).toBeUndefined()
  })
})

describe('withCount', () => {
  it('macht eine abgehakte Sache wieder offen, wenn man mehr übernimmt', () => {
    expect(withCount({ count: 2, got: true }, 3)).toEqual({ count: 3, got: false })
  })

  it('lässt das Häkchen stehen, wenn man weniger übernimmt', () => {
    expect(withCount({ count: 2, got: true }, 1)).toEqual({ count: 1, got: true })
  })

  it('beginnt ohne bisherigen Anteil offen', () => {
    expect(withCount(undefined, 1)).toEqual({ count: 1, got: false })
  })

  it('bleibt bei ganzen Zahlen zwischen 0 und der Obergrenze', () => {
    expect(withCount({ count: 0, got: false }, -1).count).toBe(0)
    expect(withCount(undefined, 2.6).count).toBe(3)
    expect(withCount(undefined, NaN).count).toBe(0)
    expect(withCount(undefined, 123456).count).toBe(9999)
  })
})

describe('myShopping', () => {
  const shares = new Map([
    ['Salat', { count: 1, got: true }],
    ['Becher', { count: 20, got: false }],
    ['Kuchen', { count: 0, got: false }],
  ])
  const names = (...things: string[]) =>
    myShopping(things, (name) => shares.get(name)).map((item) => item.thing)

  it('zeigt nur, was man selbst mitbringt, auch Abgehaktes, in der Reihenfolge der Liste', () => {
    expect(names('Brot', 'Salat', 'Kuchen', 'Becher')).toEqual(['Salat', 'Becher'])
  })
})

describe('sortThings', () => {
  const thing = (thing_id: string, created_at: string) => ({ thing_id, created_at })

  it('stellt die neueste Sache nach oben, bei gleicher Zeit auf jedem Gerät gleich', () => {
    const rows = [
      thing('b', '2026-12-04T10:00:00Z'),
      thing('neu', '2026-12-04T11:00:00Z'),
      thing('a', '2026-12-04T10:00:00Z'),
    ]
    const order = ['neu', 'a', 'b']
    expect(sortThings(rows).map((t) => t.thing_id)).toEqual(order)
    expect(sortThings([...rows].reverse()).map((t) => t.thing_id)).toEqual(order)
  })
})
