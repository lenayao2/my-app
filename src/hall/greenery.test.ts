import { describe, expect, it } from 'vitest'
import { CENTRE_TABLE, HALL } from './hallLayout'
import { FLOWER_COLOURS, flowers, ivyStrands, leaves, pots } from './greenery'

const BOOKCASE_TOP = HALL.baseHeight + HALL.levels * HALL.levelHeight
/** How far from the middle you can walk. */
const WALK_LIMIT = HALL.radius - HALL.bookcaseDepth - 0.35

const flat = ([x, , z]: [number, number, number]) => Math.hypot(x, z)
/** Compass degrees from the big window (0), between -180 and 180. */
const compass = ([x, , z]: [number, number, number]) => (Math.atan2(x, -z) * 180) / Math.PI

describe('greenery in the hall', () => {
  it('hangs ivy from the ledge at the base of the dome, down over the tops of the bookcases', () => {
    const hanging = ivyStrands().filter((strand) => strand.kind === 'hanging')
    expect(hanging.length).toBeGreaterThanOrEqual(10)
    for (const strand of hanging) {
      const [top, ...rest] = strand.points
      expect(top[1]).toBeCloseTo(HALL.wallHeight, 0)
      for (const point of rest) expect(point[1]).toBeLessThan(top[1])
      // Draping over the bookcases, never far down their faces.
      for (const point of strand.points) expect(point[1]).toBeGreaterThan(BOOKCASE_TOP - 1.6)
      // Never in front of the big window.
      expect(Math.abs(compass(top))).toBeGreaterThan(25)
    }
  })

  it('climbs a few strands up the stone either side of the big window', () => {
    const climbing = ivyStrands().filter((strand) => strand.kind === 'climbing')
    const sides = new Set(climbing.map((strand) => Math.sign(compass(strand.points[0]))))
    expect(sides).toEqual(new Set([-1, 1]))
    for (const strand of climbing) {
      expect(strand.points.at(-1)![1]).toBeGreaterThan(strand.points[0][1] + 2)
    }
  })

  it('stands pots either side of the big window, out of the way of walking, and none by the door', () => {
    const placed = pots()
    const byWindow = placed.filter((pot) => Math.abs(compass(pot.position)) < 30)
    const byDoor = placed.filter((pot) => Math.abs(compass(pot.position)) > 150)
    expect(byWindow).toHaveLength(2)
    expect(byDoor).toHaveLength(0)
    for (const pot of byWindow) {
      expect(flat(pot.position)).toBeGreaterThan(WALK_LIMIT)
      expect(flat(pot.position)).toBeLessThan(HALL.radius)
      // Not right in front of the middle of the window, where the sunbeam comes in.
      expect(Math.abs(compass(pot.position))).toBeGreaterThan(12)
    }
  })

  it('puts a couple of small flower pots on the table', () => {
    const onTable = pots().filter((pot) => pot.position[1] > 0.5)
    expect(onTable.length).toBeGreaterThanOrEqual(1)
    for (const pot of onTable) {
      expect(pot.position[1]).toBeCloseTo(CENTRE_TABLE.height, 1)
      expect(flat(pot.position)).toBeLessThan(CENTRE_TABLE.radius - 0.1)
    }
  })

  it('keeps flowers sparing and in soft colours', () => {
    const leafCount = leaves().length
    const blooms = flowers()
    expect(leafCount).toBeGreaterThan(500)
    expect(blooms.length / leafCount).toBeGreaterThan(0.02)
    expect(blooms.length / leafCount).toBeLessThan(0.15)
    for (const bloom of blooms) expect(FLOWER_COLOURS).toContain(bloom.colour)
  })

  it('is the same every visit', () => {
    expect(leaves()).toEqual(leaves())
  })
})
