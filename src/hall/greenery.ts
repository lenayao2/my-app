import { CENTRE_TABLE, HALL, compassPoint } from './hallLayout'

/*
 * The hall's greenery, cared-for rather than overgrown: ivy hanging from the
 * ledge at the base of the dome over the bookcases, a few strands climbing the
 * stone beside the big window, potted plants by the window, and small
 * flower pots on the table. Everything is placed from fixed "random"
 * numbers, so it looks natural but is the same every visit.
 */

type Point = [number, number, number]

const BOOKCASE_TOP = HALL.baseHeight + HALL.levels * HALL.levelHeight
/** Soft flower colours: cream, pale pink, lavender. */
export const FLOWER_COLOURS = ['#efe6d2', '#e8c4c8', '#c7b6dd'] as const

export interface IvyStrand {
  kind: 'hanging' | 'climbing'
  /** The strand's path, from where it grows to its tip. */
  points: Point[]
}

export interface Leaf {
  position: Point
  rotation: Point
  size: number
  /** 0 to 1: how light a green the leaf is. */
  shade: number
}

export interface Flower {
  position: Point
  size: number
  colour: (typeof FLOWER_COLOURS)[number]
}

export interface Pot {
  kind: 'leafy' | 'flowers'
  /** The middle of the pot's base. */
  position: Point
  radius: number
  height: number
}

/** A steady pseudo-random number from 0 to 1. */
function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453
  return value - Math.floor(value)
}

/** Where along the walls the bookcases stand, as compass ranges, kept a little in from their ends. */
const BOOKCASE_STRETCHES: [number, number][] = [
  [-76, -26],
  [26, 76],
  [104, 154],
  [206, 256],
]
const HANGING_PER_STRETCH = 6

/** A point at a compass direction, distance from the middle, and height. */
function at(degrees: number, distance: number, height: number): Point {
  const [x, z] = compassPoint(degrees, distance)
  return [x, height, z]
}

/** The ivy strands: hanging over each bookcase from the dome's ledge, and climbing beside the big window. */
export function ivyStrands(): IvyStrand[] {
  const hanging = BOOKCASE_STRETCHES.flatMap(([from, to], stretch) =>
    Array.from({ length: HANGING_PER_STRETCH }, (_, index) => {
      const seed = stretch * 10 + index
      const degrees = from + ((index + 0.2 + seeded(seed, 1) * 0.6) / HANGING_PER_STRETCH) * (to - from)
      const drop = 0.8 + seeded(seed, 2) * 0.7
      const steps = 14
      const points = Array.from({ length: steps + 1 }, (_, step) => {
        const t = step / steps
        const height = HALL.wallHeight - t * (HALL.wallHeight - BOOKCASE_TOP + drop)
        // Out over the cornice, then hanging straight down in front of the top shelves.
        const out = Math.min(1, t * 2.2)
        const distance = HALL.radius - 0.12 - out * (HALL.bookcaseDepth + 0.22)
        const sway = Math.sin(t * Math.PI * 1.5 + seed) * 0.6
        return at(degrees + sway, distance, height)
      })
      return { kind: 'hanging' as const, points }
    }),
  )
  const climbing = [-1, 1].flatMap((side) =>
    [0, 1].map((strand) => {
      const seed = 100 + (side + 1) * 5 + strand
      const degrees = side * (19.5 + strand * 1.2)
      const reach = 4.2 + seeded(seed, 3) * 1.8
      const steps = 18
      const points = Array.from({ length: steps + 1 }, (_, step) => {
        const t = step / steps
        const wander = Math.sin(t * 9 + seed) * 0.35
        return at(degrees + wander, HALL.radius - 0.1, 0.5 + t * reach)
      })
      return { kind: 'climbing' as const, points }
    }),
  )
  return [...hanging, ...climbing]
}

/** The pots: leafy plants either side of the big window, and flowers on the table. */
export function pots(): Pot[] {
  const top = CENTRE_TABLE.height
  return [
    { kind: 'leafy', position: at(-19.5, 6.95, 0), radius: 0.24, height: 0.42 },
    { kind: 'leafy', position: at(19.5, 6.95, 0), radius: 0.24, height: 0.42 },
    { kind: 'flowers', position: [-0.75, top, 0.55], radius: 0.06, height: 0.1 },
    { kind: 'flowers', position: [0.5, top, -0.78], radius: 0.06, height: 0.1 },
  ]
}

/** Leaves along every ivy strand, about one every 5 cm, each turned its own way. */
function ivyLeaves(): Leaf[] {
  return ivyStrands().flatMap((strand, strandIndex) =>
    strand.points.slice(1).flatMap((point, index) => {
      const previous = strand.points[index]
      const length = Math.hypot(point[0] - previous[0], point[1] - previous[1], point[2] - previous[2])
      const count = Math.max(1, Math.round(length / 0.05))
      return Array.from({ length: count }, (_, k) => {
        const seed = strandIndex * 1000 + index * 10 + k
        const t = (k + seeded(seed, 4)) / count
        const jitter = (axis: number) => (seeded(seed, 5 + axis) - 0.5) * 0.22
        return {
          position: [0, 1, 2].map(
            (axis) => previous[axis] + (point[axis] - previous[axis]) * t + jitter(axis),
          ) as Point,
          rotation: [seeded(seed, 8) * 6.28, seeded(seed, 9) * 6.28, seeded(seed, 10) * 6.28] as Point,
          size: 0.1 + seeded(seed, 11) * 0.07,
          shade: seeded(seed, 12),
        }
      })
    }),
  )
}

/** Leaves for a potted plant: arching stems for a leafy plant, a small tuft for flowers. */
function potLeaves(pot: Pot, potIndex: number): Leaf[] {
  const [baseX, baseY, baseZ] = pot.position
  const soil = baseY + pot.height
  if (pot.kind === 'leafy') {
    return Array.from({ length: 9 }, (_, stem) =>
      Array.from({ length: 8 }, (_, step) => {
        const seed = 5000 + potIndex * 200 + stem * 10 + step
        const angle = (stem / 9) * Math.PI * 2 + seeded(seed, 1) * 0.4
        const t = (step + 1) / 8
        // Rising, then arching outwards and drooping a little at the tips.
        const out = t * 0.55
        const height = Math.sin(t * Math.PI * 0.8) * 0.75
        return {
          position: [baseX + Math.cos(angle) * out, soil + height, baseZ + Math.sin(angle) * out] as Point,
          rotation: [seeded(seed, 2) * 6.28, angle, seeded(seed, 3) * 6.28] as Point,
          size: 0.12 + seeded(seed, 4) * 0.06,
          shade: seeded(seed, 5),
        }
      }),
    ).flat()
  }
  return Array.from({ length: 10 }, (_, index) => {
    const seed = 7000 + potIndex * 50 + index
    const angle = seeded(seed, 1) * Math.PI * 2
    const out = seeded(seed, 2) * 0.05
    return {
      position: [baseX + Math.cos(angle) * out, soil + 0.03 + seeded(seed, 3) * 0.08, baseZ + Math.sin(angle) * out] as Point,
      rotation: [seeded(seed, 4) * 6.28, angle, seeded(seed, 5) * 6.28] as Point,
      size: 0.035 + seeded(seed, 6) * 0.02,
      shade: seeded(seed, 7),
    }
  })
}

/** Every leaf in the hall: the ivy's and the potted plants'. */
export function leaves(): Leaf[] {
  return [...ivyLeaves(), ...pots().flatMap((pot, index) => potLeaves(pot, index))]
}

/** Flowers: a few scattered along the ivy, and small clusters in the table's flower pots. */
export function flowers(): Flower[] {
  const onIvy = ivyLeaves()
    .filter((_, index) => index % 17 === 3)
    .map((leaf, index) => ({
      position: leaf.position,
      size: 0.035 + seeded(index, 21) * 0.015,
      colour: FLOWER_COLOURS[index % FLOWER_COLOURS.length],
    }))
  const inPots = pots()
    .filter((pot) => pot.kind === 'flowers')
    .flatMap((pot, potIndex) =>
      Array.from({ length: 8 }, (_, index) => {
        const seed = 8000 + potIndex * 20 + index
        const angle = seeded(seed, 1) * Math.PI * 2
        const out = seeded(seed, 2) * 0.06
        const [x, y, z] = pot.position
        return {
          position: [x + Math.cos(angle) * out, y + pot.height + 0.08 + seeded(seed, 3) * 0.06, z + Math.sin(angle) * out] as Point,
          size: 0.022 + seeded(seed, 4) * 0.01,
          colour: FLOWER_COLOURS[(potIndex + index) % FLOWER_COLOURS.length],
        }
      }),
    )
  return [...onIvy, ...inPots]
}
