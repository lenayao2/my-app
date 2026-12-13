import { describe, expect, it } from 'vitest'
import { daylightPixels, softDiscPixels, softPatchPixels } from './glowTextures'

const SIZE = 64

/** The red, green, blue, and see-through values of the pixel at column x, row y. */
function pixel(pixels: Uint8Array, x: number, y: number) {
  const at = (y * SIZE + x) * 4
  return { r: pixels[at], g: pixels[at + 1], b: pixels[at + 2], a: pixels[at + 3] }
}

function everyPixel(pixels: Uint8Array) {
  return Array.from({ length: SIZE * SIZE }, (_, index) =>
    pixel(pixels, index % SIZE, Math.floor(index / SIZE)),
  )
}

describe('soft glow pictures, worked out without a canvas (Safari adds coloured noise to canvases)', () => {
  it('makes a round glow: pure white, solid in the middle, fading to nothing at the edge', () => {
    const pixels = softDiscPixels(SIZE)
    expect(pixels).toHaveLength(SIZE * SIZE * 4)
    for (const { r, g, b } of everyPixel(pixels)) expect([r, g, b]).toEqual([255, 255, 255])
    expect(pixel(pixels, SIZE / 2, SIZE / 2).a).toBeGreaterThan(240)
    expect(pixel(pixels, 0, 0).a).toBe(0)
    expect(pixel(pixels, 0, SIZE / 2).a).toBeLessThan(10)
  })

  it('makes a sun patch: pure white, solid in the middle, faded at all four edges', () => {
    const pixels = softPatchPixels(SIZE)
    for (const { r, g, b } of everyPixel(pixels)) expect([r, g, b]).toEqual([255, 255, 255])
    expect(pixel(pixels, SIZE / 2, SIZE / 2).a).toBeGreaterThan(245)
    // Fading gradually all the way from the middle, with no flat band and no visible rim.
    expect(pixel(pixels, SIZE / 4, SIZE / 2).a).toBeLessThan(220)
    expect(pixel(pixels, SIZE / 4, SIZE / 2).a).toBeGreaterThan(60)
    for (const [x, y] of [
      [0, SIZE / 2],
      [SIZE - 1, SIZE / 2],
      [SIZE / 2, 0],
      [SIZE / 2, SIZE - 1],
    ]) {
      expect(pixel(pixels, x, y).a).toBeLessThan(20)
    }
  })

  it('makes window daylight: solid, warm, brightest in the middle, with no stray colours', () => {
    const pixels = daylightPixels(SIZE)
    const middle = pixel(pixels, SIZE / 2, Math.round(SIZE * 0.45))
    const corner = pixel(pixels, 0, 0)
    expect(middle.b).toBeGreaterThan(corner.b)
    for (const { r, g, b, a } of everyPixel(pixels)) {
      expect(a).toBe(255)
      // Warm white to gold: red ≥ green ≥ blue everywhere.
      expect(r).toBeGreaterThanOrEqual(g)
      expect(g).toBeGreaterThanOrEqual(b)
    }
    // The same on the left and right.
    expect(pixel(pixels, 5, 20)).toEqual(pixel(pixels, SIZE - 6, 20))
  })
})
