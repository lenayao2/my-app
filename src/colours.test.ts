import { describe, expect, it } from 'vitest'
import { colourFamilyOf, paletteFromPixels } from './colours'

describe('colourFamilyOf', () => {
  it('sorts colours into families people name', () => {
    const cases: [number[], string][] = [
      [[220, 30, 30], 'red'],
      [[240, 140, 30], 'orange'],
      [[240, 220, 40], 'yellow'],
      [[40, 160, 60], 'green'],
      [[0, 128, 128], 'teal'],
      [[20, 30, 110], 'blue'],
      [[135, 206, 235], 'blue'],
      [[120, 50, 180], 'purple'],
      [[255, 105, 180], 'pink'],
      [[120, 70, 30], 'brown'],
      [[10, 10, 12], 'black'],
      [[128, 128, 128], 'grey'],
      [[250, 250, 248], 'white'],
    ]
    for (const [[r, g, b], family] of cases) {
      expect(colourFamilyOf(r, g, b), `rgb(${r}, ${g}, ${b})`).toBe(family)
    }
  })
})

describe('paletteFromPixels', () => {
  it('lists the main colours by how much of the image they cover, with averages', () => {
    // 7 blue pixels, 3 red ones, and 1 fully see-through pixel that's left out.
    const blue = [20, 40, 200, 255]
    const red = [210, 20, 20, 255]
    const pixels = [
      ...Array.from({ length: 7 }, () => blue).flat(),
      ...Array.from({ length: 3 }, () => red).flat(),
      0, 0, 0, 0,
    ]
    expect(paletteFromPixels(Uint8ClampedArray.from(pixels))).toEqual([
      { family: 'blue', share: 0.7, hex: '#1428c8' },
      { family: 'red', share: 0.3, hex: '#d21414' },
    ])
  })

  it('leaves out colours that cover only a tiny part', () => {
    const pixels = [
      ...Array.from({ length: 98 }, () => [250, 250, 250, 255]).flat(),
      ...Array.from({ length: 2 }, () => [220, 30, 30, 255]).flat(),
    ]
    const families = paletteFromPixels(Uint8ClampedArray.from(pixels)).map((c) => c.family)
    expect(families).toEqual(['white'])
  })
})
