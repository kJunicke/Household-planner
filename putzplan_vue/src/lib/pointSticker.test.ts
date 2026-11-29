import { describe, expect, it } from 'vitest'
import { stickerStage } from './pointSticker'

describe('stickerStage', () => {
  // Die Bänder folgen den Schnelloptionen des Startbestands (1, 2, 3, 5, 8, 12):
  // jede von ihnen beginnt ein Band, damit benachbarte Knöpfe verschieden aussehen.
  it.each([
    [0, 0],
    [1, 1],
    [2, 1],
    [3, 2],
    [4, 2],
    [5, 3],
    [7, 3],
    [8, 4],
    [11, 4],
    [12, 5],
    [19, 5],
    [20, 6],
    [999, 6],
  ])('%i points wear sticker %i', (points, stage) => {
    expect(stickerStage(points)).toBe(stage)
  })
})
