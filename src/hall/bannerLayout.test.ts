import { describe, expect, it } from 'vitest'
import { createStarterLibrary, libraryReducer } from '../library'
import { HALL, levelFloor, planHall } from './hallLayout'
import { BANNER, NAME_PLAQUE_DISTANCE, bannerPixels, bannerPlaces } from './bannerLayout'

const plan = planHall(createStarterLibrary())
const banners = bannerPlaces(plan)

describe('a banner over each bookcase', () => {
  it('hangs one banner centred over every bookcase', () => {
    expect(banners.map((banner) => banner.name)).toEqual(['Watch', 'Read', 'Games', 'Art'])
    plan.bookcases.forEach((bookcase, index) => {
      const widest = bookcase.pieces.reduce((best, piece) =>
        piece.endDeg - piece.startDeg > best.endDeg - best.startDeg ? piece : best,
      )
      expect(banners[index].degrees).toBeCloseTo((widest.startDeg + widest.endDeg) / 2)
    })
  })

  it('hangs from just below the dome and covers only the top two shelves', () => {
    expect(BANNER.top).toBeLessThan(HALL.wallHeight)
    expect(BANNER.top - BANNER.length).toBeGreaterThanOrEqual(levelFloor(HALL.levels - 2) - 0.05)
    expect(BANNER.length).toBeGreaterThan(1.5)
  })

  it('hangs in front of the bookcase but behind its name plaque, so the name stays readable', () => {
    expect(BANNER.distance).toBeLessThan(HALL.radius - HALL.bookcaseDepth - 0.24)
    expect(NAME_PLAQUE_DISTANCE).toBeLessThan(BANNER.distance - 0.02)
  })

  it("shows each section's emblem and its own colour", () => {
    expect(banners.map((banner) => banner.emblem)).toEqual(['eye', 'book', 'die', 'brush'])
    expect(new Set(banners.map((banner) => banner.colour)).size).toBe(4)
  })

  it('gives a section you made yourself a plain banner', () => {
    const library = libraryReducer(createStarterLibrary(), { kind: 'addSection', name: 'Podcasts' })
    const custom = bannerPlaces(planHall(library)).find((banner) => banner.name === 'Podcasts')
    expect(custom?.emblem).toBe('none')
  })
})

describe("a banner's picture", () => {
  const WIDTH = 60
  const HEIGHT = 140
  const pixel = (pixels: Uint8Array, x: number, y: number) => {
    const at = (y * WIDTH + x) * 4
    return { r: pixels[at], g: pixels[at + 1], b: pixels[at + 2], a: pixels[at + 3] }
  }
  const isGold = ({ r, g, b }: { r: number; g: number; b: number }) => r > 150 && g > 110 && b < 110

  it('has a forked (swallowtail) bottom edge', () => {
    const pixels = bannerPixels('eye', '#6b1c1f', WIDTH, HEIGHT)
    expect(pixel(pixels, WIDTH / 2, HEIGHT - 2).a).toBe(0)
    expect(pixel(pixels, 3, HEIGHT - 3).a).toBe(255)
    expect(pixel(pixels, WIDTH - 4, HEIGHT - 3).a).toBe(255)
  })

  it('has a gold border and the cloth colour inside it', () => {
    const pixels = bannerPixels('none', '#6b1c1f', WIDTH, HEIGHT)
    expect(isGold(pixel(pixels, 2, Math.round(HEIGHT / 3)))).toBe(true)
    const cloth = pixel(pixels, WIDTH / 4, Math.round(HEIGHT * 0.12))
    expect(cloth.r).toBeGreaterThan(cloth.g + 30)
    expect(cloth.a).toBe(255)
  })

  it('draws each emblem in gold in the lower half', () => {
    for (const emblem of ['eye', 'book', 'die', 'brush'] as const) {
      const pixels = bannerPixels(emblem, '#22303f', WIDTH, HEIGHT)
      let gold = 0
      for (let y = Math.round(HEIGHT * 0.5); y < Math.round(HEIGHT * 0.8); y += 1) {
        for (let x = 6; x < WIDTH - 6; x += 1) if (isGold(pixel(pixels, x, y))) gold += 1
      }
      expect(gold).toBeGreaterThan(20)
    }
  })
})
