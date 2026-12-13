import { describe, expect, it } from 'vitest'
import { HALL } from './hallLayout'
import { MAP_PLACE, mapPixels } from './mapDrawing'

const WIDTH = 120
const HEIGHT = 90

function pixel(pixels: Uint8Array, x: number, y: number) {
  const at = (y * WIDTH + x) * 4
  return { r: pixels[at], g: pixels[at + 1], b: pixels[at + 2] }
}
const brightness = ({ r, g, b }: { r: number; g: number; b: number }) => (r + g + b) / 3

describe('the old map above the door', () => {
  it('hangs above the door, within the gap between the bookcases either side', () => {
    const doorTop = 3.8
    expect(MAP_PLACE.degrees).toBe(180)
    expect(MAP_PLACE.bottom).toBeGreaterThan(doorTop + 0.4)
    expect(MAP_PLACE.bottom + MAP_PLACE.height).toBeLessThan(HALL.wallHeight - 0.5)
    const gap = 2 * HALL.radius * Math.sin((HALL.entranceHalfAngle * Math.PI) / 180)
    expect(MAP_PLACE.width).toBeLessThan(gap - 1)
  })

  it('is big enough to fill much of the wall above the door', () => {
    expect(MAP_PLACE.width).toBeGreaterThanOrEqual(3)
    expect(MAP_PLACE.height).toBeGreaterThanOrEqual(2.2)
  })

  it("follows the round wall's curve, just in front of it", () => {
    expect(MAP_PLACE.radius).toBeLessThan(HALL.radius)
    expect(MAP_PLACE.radius).toBeGreaterThan(HALL.radius - 0.1)
    // Its width is measured along the curve: the arc it covers, either side of the door.
    const arcDegrees = ((MAP_PLACE.width / MAP_PLACE.radius) * 180) / Math.PI
    expect(arcDegrees / 2).toBeCloseTo(MAP_PLACE.halfAngleDegrees)
    expect(MAP_PLACE.halfAngleDegrees).toBeLessThan(HALL.entranceHalfAngle - 4)
  })

  it('is drawn as old parchment: a dark border, worn darker edges, land and sea, and a compass rose', () => {
    const pixels = mapPixels(WIDTH, HEIGHT)
    expect(pixels).toHaveLength(WIDTH * HEIGHT * 4)
    const middle = brightness(pixel(pixels, WIDTH / 2, HEIGHT / 2))
    // The border line runs a little in from the edge.
    expect(brightness(pixel(pixels, Math.round(WIDTH * 0.04), HEIGHT / 2))).toBeLessThan(middle - 40)
    // Worn darker towards the corners than in the middle, outside the border.
    expect(brightness(pixel(pixels, 1, 1))).toBeLessThan(brightness(pixel(pixels, WIDTH / 3, HEIGHT / 3)))

    let land = 0
    for (let y = 0; y < HEIGHT; y += 1) {
      for (let x = 0; x < WIDTH; x += 1) {
        const { r, b } = pixel(pixels, x, y)
        // Land is tinted a little browner (redder against blue) than the sea.
        if (r - b > 62) land += 1
      }
    }
    expect(land / (WIDTH * HEIGHT)).toBeGreaterThan(0.15)
    expect(land / (WIDTH * HEIGHT)).toBeLessThan(0.6)

    // The compass rose's lines cross at its middle, near the bottom right corner.
    const rose = pixel(pixels, Math.round(WIDTH * 0.84), Math.round(HEIGHT * 0.78))
    expect(brightness(rose)).toBeLessThan(middle - 40)
  })
})
