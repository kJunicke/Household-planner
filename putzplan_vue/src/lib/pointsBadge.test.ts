import { describe, expect, it } from 'vitest'

import { badgeStage, pointsLabel, pointsShapeClass, pointsTitle } from './pointsBadge'

const task = (displayPoints: number) => ({ unrated: false, isProject: false, displayPoints })
const project = (displayPoints: number) => ({ unrated: false, isProject: true, displayPoints })
const unrated = { unrated: true, isProject: false, displayPoints: 0 }

describe('pointsLabel', () => {
  it('unbewertet steht das Wort mit weichem Trennzeichen da', () => {
    expect(pointsLabel(unrated)).toBe('unbe­wertet')
  })

  it('an der Aufgabe die Zahl, auch vierstellig', () => {
    expect(pointsLabel(task(0))).toBe('0')
    expect(pointsLabel(task(12))).toBe('12')
    expect(pointsLabel(task(1500))).toBe('1500')
  })

  it('nur das Projekt klemmt bei 999+', () => {
    expect(pointsLabel(project(999))).toBe('999')
    expect(pointsLabel(project(1000))).toBe('999+')
  })
})

describe('badgeStage', () => {
  it.each([
    [0, 1],
    [9, 1],
    [10, 2],
    [24, 2],
    [25, 3],
    [49, 3],
    [50, 4],
    [99, 4],
    [100, 5],
    [1500, 5],
  ])('%i verschlungene Punkte sind Stufe %i', (points, stage) => {
    expect(badgeStage(points)).toBe(stage)
  })
})

describe('pointsShapeClass', () => {
  it('unbewertet nur die eigene Klasse', () => {
    expect(pointsShapeClass(unrated)).toBe('points--unrated')
  })

  it('an der Aufgabe der Sticker nach Band, ab drei Stellen mit Passung', () => {
    expect(pointsShapeClass(task(0))).toBe('points--s0')
    expect(pointsShapeClass(task(2))).toBe('points--s1')
    expect(pointsShapeClass(task(21))).toBe('points--s6')
    expect(pointsShapeClass(task(120))).toEqual(['points--s6', 'points--fit3'])
    // Ein negativer Wert fällt auf den Kreis ohne Wert, behält aber seine Stellen.
    expect(pointsShapeClass(task(-5))).toBe('points--s0')
    expect(pointsShapeClass(task(-50))).toEqual(['points--s0', 'points--fit3'])
  })

  it('am Projekt das Abzeichen; die Stufe rechnet ungeklemmt, die Passung nach dem Text', () => {
    expect(pointsShapeClass(project(7))).toEqual(['points--badge', 'points--b1', 'points--fit1'])
    expect(pointsShapeClass(project(21))).toEqual(['points--badge', 'points--b2', 'points--fit2'])
    expect(pointsShapeClass(project(250))).toEqual(['points--badge', 'points--b5', 'points--fit3'])
    expect(pointsShapeClass(project(1500))).toEqual(['points--badge', 'points--b5', 'points--fit4'])
  })
})

describe('pointsTitle', () => {
  it('unbewertet sagt er, was beim Erledigen geschieht', () => {
    expect(pointsTitle(unrated)).toBe('unbewertet — beim Erledigen bewerten')
  })

  it('nur wo die Klemme etwas verschweigt', () => {
    expect(pointsTitle(project(1500))).toBe('Bisher verschlungene Punkte: 1500')
    expect(pointsTitle(project(999))).toBeUndefined()
    expect(pointsTitle(task(1500))).toBeUndefined()
  })
})
