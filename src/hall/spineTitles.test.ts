import { describe, expect, it } from 'vitest'
import { SPINE_SLOT, atlasSlot, fitSpineTitle } from './spineTitles'

/** A pretend ruler: every letter is half as wide as the font is tall. */
const measure = (text: string, size: number) => text.length * size * 0.5

describe('fitting a title onto a spine', () => {
  it('keeps a short title at full size', () => {
    expect(fitSpineTitle('Arcane', measure)).toEqual({ text: 'Arcane', size: SPINE_SLOT.largestFont })
  })

  it('shrinks a longer title so it fits', () => {
    const fitted = fitSpineTitle("Frieren: Beyond Journey's End", measure)
    expect(fitted.text).toBe("Frieren: Beyond Journey's End")
    expect(fitted.size).toBeLessThan(SPINE_SLOT.largestFont)
    expect(measure(fitted.text, fitted.size)).toBeLessThanOrEqual(SPINE_SLOT.room)
  })

  it('cuts a very long title short with "…" at the smallest size', () => {
    const fitted = fitSpineTitle(
      "That Time I Got Reincarnated as a Slime: Visions of Coleus and Many More",
      measure,
    )
    expect(fitted.size).toBe(SPINE_SLOT.smallestFont)
    expect(fitted.text.endsWith('…')).toBe(true)
    expect(fitted.text.startsWith('That Time I Got')).toBe(true)
    expect(measure(fitted.text, fitted.size)).toBeLessThanOrEqual(SPINE_SLOT.room)
  })
})

describe('sharing title sheets between books', () => {
  it('gives each book its own place on a sheet, filling rows and then new sheets', () => {
    const perRow = SPINE_SLOT.sheetSize / SPINE_SLOT.width
    const perSheet = perRow * (SPINE_SLOT.sheetSize / SPINE_SLOT.height)
    expect(atlasSlot(0)).toEqual({ sheet: 0, x: 0, y: 0 })
    expect(atlasSlot(1)).toEqual({ sheet: 0, x: SPINE_SLOT.width, y: 0 })
    expect(atlasSlot(perRow)).toEqual({ sheet: 0, x: 0, y: SPINE_SLOT.height })
    expect(atlasSlot(perSheet)).toEqual({ sheet: 1, x: 0, y: 0 })
  })
})
