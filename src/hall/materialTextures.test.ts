import { describe, expect, it } from 'vitest'
import { flagstonePixels, rugPixels, stoneBlockPixels } from './materialTextures'

const SIZE = 64

function pixel(pixels: Uint8Array, x: number, y: number) {
  const at = (y * SIZE + x) * 4
  return { r: pixels[at], g: pixels[at + 1], b: pixels[at + 2], a: pixels[at + 3] }
}

function allPixels(pixels: Uint8Array) {
  return Array.from({ length: SIZE * SIZE }, (_, index) =>
    pixel(pixels, index % SIZE, Math.floor(index / SIZE)),
  )
}

const brightness = ({ r, g, b }: { r: number; g: number; b: number }) => (r + g + b) / 3

/** How much brightness varies across the picture (0 would be one flat colour). */
function spread(pixels: Uint8Array) {
  const values = allPixels(pixels).map(brightness)
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length)
}

/** True if the picture's left edge continues its right edge, and its top its bottom. */
function tiles(pixels: Uint8Array) {
  for (let i = 0; i < SIZE; i += 1) {
    if (Math.abs(brightness(pixel(pixels, 0, i)) - brightness(pixel(pixels, SIZE - 1, i))) > 40) return false
    if (Math.abs(brightness(pixel(pixels, i, 0)) - brightness(pixel(pixels, i, SIZE - 1))) > 40) return false
  }
  return true
}

describe('textures worked out in code (no canvas, so Safari adds no noise)', () => {
  it('makes stone blocks with darker mortar between them, repeating seamlessly', () => {
    const stone = stoneBlockPixels(SIZE)
    // Row 0 runs along a mortar line; the middle of the first row of blocks is stone.
    const mortar = brightness(pixel(stone, 10, 0))
    const block = brightness(pixel(stone, 10, SIZE / 8))
    expect(mortar).toBeLessThan(block - 12)
    expect(tiles(stone)).toBe(true)
  })

  it('keeps the stone dark and the mortar subtle, so it reads as old stone rather than tiles', () => {
    for (const make of [stoneBlockPixels, flagstonePixels]) {
      const values = allPixels(make(SIZE)).map(brightness)
      const average = values.reduce((sum, value) => sum + value, 0) / values.length
      expect(average).toBeLessThan(70)
      expect(Math.min(...values)).toBeGreaterThan(15)
    }
  })

  it('makes large floor flagstones with dark joints, each stone a slightly different shade', () => {
    const floor = flagstonePixels(SIZE)
    const joint = brightness(pixel(floor, 5, 0))
    const stone = brightness(pixel(floor, 5, SIZE / 4))
    expect(joint).toBeLessThan(stone - 10)
    expect(spread(floor)).toBeGreaterThan(6)
    expect(tiles(floor)).toBe(true)
  })

  it('makes a simple round rug: one deep red, one gold ring near the edge, see-through outside', () => {
    const rug = rugPixels(SIZE)
    const isRed = ({ r, g, b }: { r: number; g: number; b: number }) => r > g + 30 && r > b + 30
    // Red all the way from the middle out to the ring.
    for (const y of [SIZE / 2, SIZE * 0.35, SIZE * 0.2, SIZE * 0.12]) {
      expect(isRed(pixel(rug, SIZE / 2, Math.round(y)))).toBe(true)
    }
    const ring = pixel(rug, SIZE / 2, Math.round(SIZE * 0.06))
    expect(ring.g).toBeGreaterThan(70)
    expect(ring.b).toBeLessThan(ring.g - 30)
    expect(isRed(pixel(rug, SIZE / 2, 1))).toBe(true)
    expect(pixel(rug, 0, 0).a).toBe(0)
  })
})
