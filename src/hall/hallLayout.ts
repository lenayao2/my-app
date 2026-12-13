import { SORT_NAMES, shelfSort, sortedItems, type Library } from '../library'

/**
 * The walk-in library's measurements, in metres. The hall is round: bookcases
 * curve around the wall, with a big window straight ahead of the entrance.
 *
 * Directions are compass degrees seen from above: 0 is the big window (north),
 * 90 is to the right of it (east), 180 is the entrance behind you.
 */
export const HALL = {
  radius: 7.5,
  bookcaseDepth: 0.5,
  /** Shelf levels in each bookcase, from the floor up. */
  levels: 14,
  levelHeight: 0.62,
  /** The plinth under the lowest level. */
  baseHeight: 0.3,
  boardThickness: 0.04,
  /** Where the round wall ends and the dome begins, just above the big window. */
  wallHeight: 10.5,
  /** How far the dome rises above the wall: a low dome, cosier than a half ball. */
  domeHeight: 5.5,
  /** The big arched window straight across from the entrance. */
  bigWindow: { width: 4.6, height: 9.3, bottom: 0.9 },
  eyeHeight: 1.6,
  /** Half the width of the gap in the bookcases for the big window. */
  windowHalfAngle: 22,
  /** Half the width of the gaps on the left and right for the smaller side windows. */
  sideWindowHalfAngle: 10,
  /** Half the width of the gap for the entrance. */
  entranceHalfAngle: 22,
  walkSpeed: 3.2,
} as const

/** Space left at each end of a cubby's shelf, clear of the uprights, in metres. */
const END_MARGIN = 0.08
/** How wide a shelf's name plaque is, in metres; the scene draws it this size. */
export const SHELF_LABEL_WIDTH = 1.4
/** The level the first shelf of books stands on: the second up (Lena doesn't like looking down). */
const FIRST_LEVEL = 1
/** Bookcase pieces narrower than this (in degrees) are left out as slivers. */
const SMALLEST_PIECE = 10
/** Where you stand when you walk in: just inside the entrance, facing the window. */
export const START_POSITION: [number, number] = [0, HALL.radius - 2]

/** How wide the cubbies in a bookcase are meant to be, in metres. */
const BAY_WIDTH = 2
/** The stretches of wall the bookcases can use, going clockwise from the west side window. */
const WALL_STRETCHES: [number, number][] = [
  [-90 + HALL.sideWindowHalfAngle, -HALL.windowHalfAngle],
  [HALL.windowHalfAngle, 90 - HALL.sideWindowHalfAngle],
  [90 + HALL.sideWindowHalfAngle, 180 - HALL.entranceHalfAngle],
  [180 + HALL.entranceHalfAngle, 270 - HALL.sideWindowHalfAngle],
]

export interface BookcasePiece {
  startDeg: number
  endDeg: number
}

export interface HallBookcase {
  sectionId: string
  name: string
  /** One or more curved stretches; a bookcase can be split by the window or entrance. */
  pieces: BookcasePiece[]
}

export interface HallBook {
  itemId: string
  sectionId: string
  title: string
  done: boolean
  /** Which shelf level it stands on, counting up from 0 at the bottom. */
  level: number
  /** Its centre. */
  position: [number, number, number]
  /** Turns it to face the middle of the hall. */
  rotationY: number
  width: number
  height: number
  depth: number
  colour: string
}

export interface HallShelfLabel {
  shelfId: string
  name: string
  level: number
  position: [number, number, number]
  rotationY: number
}

export interface HallPlan {
  bookcases: HallBookcase[]
  books: HallBook[]
  shelfLabels: HallShelfLabel[]
  /** Books that didn't fit once every level was full. */
  leftOver: number
}

/** The point at a compass direction and distance from the centre, as [x, z]. */
export function compassPoint(degrees: number, distance: number): [number, number] {
  const radians = (degrees * Math.PI) / 180
  return [distance * Math.sin(radians), -distance * Math.cos(radians)]
}

/**
 * How far from the centre to stand a flat window (or door) of this width, so
 * its edges stay in front of the round wall instead of hiding behind it.
 */
export function windowDistance(width: number): number {
  return Math.sqrt(HALL.radius ** 2 - (width / 2) ** 2) - 0.03
}

const DOME_WINDOW_COUNT = 16
/** How high a small dome window's centre sits above where the dome starts. */
const DOME_WINDOW_RISE = 1.4
/** How far each small window sits in from the curve, so its corners don't hide behind it. */
const DOME_WINDOW_INSET = 0.18

export interface DomeWindow {
  position: [number, number, number]
  /** Which way the window faces: in, towards the middle of the hall. */
  facing: [number, number, number]
}

/** The ring of small windows around the base of the dome, each lying along its curve. */
export function domeWindows(): DomeWindow[] {
  const up = Math.asin(DOME_WINDOW_RISE / HALL.domeHeight)
  const across = HALL.radius * Math.cos(up)
  const rise = HALL.domeHeight * Math.sin(up)
  // The dome's surface leans this way here (it's squashed, so not straight at the centre).
  const outward = across / HALL.radius ** 2
  const upward = rise / HALL.domeHeight ** 2
  const size = Math.hypot(outward, upward)
  const [lean, lift] = [outward / size, upward / size]
  return Array.from({ length: DOME_WINDOW_COUNT }, (_, index) => {
    const degrees = (index * 360) / DOME_WINDOW_COUNT + 360 / DOME_WINDOW_COUNT / 2
    const [x, z] = compassPoint(degrees, across - lean * DOME_WINDOW_INSET)
    const [inX, inZ] = compassPoint(degrees, -lean)
    return {
      position: [x, HALL.wallHeight + rise - lift * DOME_WINDOW_INSET, z],
      facing: [inX, -lift, inZ],
    }
  })
}

const OCULUS_RADIUS = 5

/** The big round window filling the top of the dome. */
export const OCULUS = {
  radius: OCULUS_RADIUS,
  position: [
    0,
    HALL.wallHeight + HALL.domeHeight * Math.sqrt(1 - (OCULUS_RADIUS / HALL.radius) ** 2) - 0.03,
    0,
  ] as [number, number, number],
}

/** The turn that makes something at this compass direction face the centre. */
export function facingCentre(degrees: number): number {
  return (-degrees * Math.PI) / 180
}

/** Splits the usable wall evenly between the sections, in order. */
function bookcasePieces(sectionCount: number): BookcasePiece[][] {
  const total = WALL_STRETCHES.reduce((sum, [start, end]) => sum + end - start, 0)
  const share = total / Math.max(sectionCount, 1)
  return Array.from({ length: sectionCount }, (_, index) => {
    const from = index * share
    const to = from + share
    const pieces: BookcasePiece[] = []
    let walked = 0
    for (const [start, end] of WALL_STRETCHES) {
      const length = end - start
      const overlapFrom = Math.max(from, walked)
      const overlapTo = Math.min(to, walked + length)
      if (overlapTo - overlapFrom >= SMALLEST_PIECE) {
        pieces.push({
          startDeg: start + overlapFrom - walked,
          endDeg: start + overlapTo - walked,
        })
      }
      walked += length
    }
    return pieces
  })
}

/**
 * Where the uprights go along a bookcase piece, as compass degrees from its
 * start to its end, splitting it into cubbies about two metres wide.
 */
export function bookcaseBays(piece: BookcasePiece): number[] {
  const metres = (((piece.endDeg - piece.startDeg) * Math.PI) / 180) * HALL.radius
  const bays = Math.max(1, Math.round(metres / BAY_WIDTH))
  const step = (piece.endDeg - piece.startDeg) / bays
  return Array.from({ length: bays + 1 }, (_, index) => piece.startDeg + index * step)
}

/** A steady number from text, so each book keeps the same size and colour. */
function hashOf(text: string): number {
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) {
    hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)
  }
  return hash >>> 0
}

const LEATHER = ['#6b2a2a', '#2f4a3a', '#2b3a5a', '#5a3d1e', '#4a2b4f', '#7a4a22', '#3a3f2a']
const PARCHMENT = ['#cdb98f', '#bfa87d', '#d8c9a3', '#c4ae86']

function between(hash: number, shift: number, low: number, high: number): number {
  return low + (((hash >>> shift) & 0xff) / 0xff) * (high - low)
}

/** The height of the top of a level's board, where books stand. */
export function levelFloor(level: number): number {
  return HALL.baseHeight + level * HALL.levelHeight + HALL.boardThickness
}

/** One cubby's shelf, which is flat: books stand in a straight line along its front. */
interface ShelfRun {
  /** The compass direction of the cubby's middle; everything in it faces the same way. */
  middleDeg: number
  /** How far the front edge of the shelf board is from the centre, straight out. */
  front: number
  /** Where along the board books start, measured sideways from its middle. */
  start: number
  /** How much room books have along the board. */
  length: number
}

/** The cubbies of a bookcase, left to right as you face it. */
function shelfRuns(pieces: BookcasePiece[]): ShelfRun[] {
  const middle = HALL.radius - HALL.bookcaseDepth / 2
  return pieces.flatMap((piece) => {
    const bays = bookcaseBays(piece)
    return bays.slice(1).map((to, index) => {
      const from = bays[index]
      const half = (((to - from) / 2) * Math.PI) / 180
      const halfWidth = middle * Math.sin(half)
      return {
        middleDeg: (from + to) / 2,
        front: middle * Math.cos(half) - HALL.bookcaseDepth / 2,
        start: -halfWidth + END_MARGIN,
        length: 2 * (halfWidth - END_MARGIN),
      }
    })
  })
}

/** A point in a cubby: `out` metres straight out from the centre, `along` from its start. */
function pointInRun(run: ShelfRun, out: number, along: number): [number, number] {
  const [outX, outZ] = compassPoint(run.middleDeg, 1)
  const radians = (run.middleDeg * Math.PI) / 180
  const sideways = run.start + along
  return [outX * out + Math.cos(radians) * sideways, outZ * out + Math.sin(radians) * sideways]
}

/**
 * Works out where everything in the hall goes. Every section gets a bookcase,
 * and its shelves are filled with books (except Art, which comes later), in
 * each shelf's chosen sort order, reading left to right. Books start on the
 * second level up, each shelf starts on a new level, and a long
 * shelf carries on along the next level up.
 */
export function planHall(library: Library): HallPlan {
  const piecesBySection = bookcasePieces(library.sections.length)
  const bookcases = library.sections.map((section, index) => ({
    sectionId: section.id,
    name: section.name,
    pieces: piecesBySection[index],
  }))

  const books: HallBook[] = []
  const shelfLabels: HallShelfLabel[] = []
  let leftOver = 0

  library.sections.forEach((section, sectionIndex) => {
    if (section.kind === 'artists') return
    const runs = shelfRuns(piecesBySection[sectionIndex] ?? [])
    let level = FIRST_LEVEL
    for (const shelf of section.shelves) {
      if (level >= HALL.levels || runs.length === 0) {
        leftOver += shelf.items.length
        continue
      }
      const [labelX, labelZ] = pointInRun(runs[0], runs[0].front - 0.02, SHELF_LABEL_WIDTH / 2)
      shelfLabels.push({
        shelfId: shelf.id,
        name: `${shelf.name} · ${SORT_NAMES[shelfSort(shelf)]}`,
        level,
        position: [labelX, levelFloor(level) - HALL.boardThickness / 2, labelZ],
        rotationY: facingCentre(runs[0].middleDeg),
      })

      let runIndex = 0
      let along = 0
      for (const item of sortedItems(shelf)) {
        const hash = hashOf(item.id)
        const width = between(hash, 0, 0.045, 0.085)
        while (level < HALL.levels && along + width > runs[runIndex].length) {
          along = 0
          runIndex += 1
          if (runIndex === runs.length) {
            runIndex = 0
            level += 1
          }
        }
        if (level >= HALL.levels) {
          leftOver += 1
          continue
        }
        const run = runs[runIndex]
        const height = between(hash, 8, 0.36, 0.5)
        const depth = between(hash, 16, 0.26, 0.32)
        const [x, z] = pointInRun(run, run.front + depth / 2 + 0.003, along + width / 2)
        const done = item.status === 'done'
        const palette = done ? LEATHER : PARCHMENT
        books.push({
          itemId: item.id,
          sectionId: section.id,
          title: item.title,
          done,
          level,
          position: [x, levelFloor(level) + height / 2, z],
          rotationY: facingCentre(run.middleDeg),
          width,
          height,
          depth,
          colour: palette[(hash >>> 24) % palette.length],
        })
        along += width + 0.004
      }
      level += 1
    }
  })

  return { bookcases, books, shelfLabels, leftOver }
}

type Point = [number, number, number]

const SUN_ELEVATION = 50
const sunUp = (SUN_ELEVATION * Math.PI) / 180

/** The sun, shining in through the big window from high in the north. */
export const SUN = {
  elevationDegrees: SUN_ELEVATION,
  /** Which way its light travels: down, and into the hall from the window. */
  direction: [0, -Math.sin(sunUp), Math.cos(sunUp)] as Point,
}

/**
 * The part of the big window the sunbeam comes through: all of it, from the
 * sill to the top of the arch (the light fades towards every edge, so the
 * arch's narrow top doesn't show as a hard corner).
 */
function beamWindow() {
  const { width, height, bottom } = HALL.bigWindow
  return {
    halfWidth: width / 2,
    low: bottom,
    high: bottom + height,
    z: -windowDistance(width),
  }
}

/**
 * A point in the sunbeam: `across` (0 to 1) left to right over the window,
 * `up` (0 to 1) from sill to arch, and `along` (0 to 1) from window to floor.
 */
export function beamPoint(across: number, up: number, along: number): Point {
  const { halfWidth, low, high, z } = beamWindow()
  const y = low + up * (high - low)
  const toFloor = y / Math.sin(sunUp)
  const [dx, dy, dz] = SUN.direction
  return [
    -halfWidth + across * 2 * halfWidth + dx * toFloor * along,
    y + dy * toFloor * along,
    z + dz * toFloor * along,
  ]
}

/** The sunbeam's corners at the window and where they land on the floor. */
export function windowBeam(): { window: Point[]; floor: Point[] } {
  const corners: [number, number][] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]
  return {
    window: corners.map(([across, up]) => beamPoint(across, up, 0)),
    floor: corners.map(([across, up]) => beamPoint(across, up, 1)),
  }
}

/** The numbers describing the sunbeam's shape, shared with the light's shader. */
export function beamShape() {
  const { halfWidth, low, high, z } = beamWindow()
  return { halfWidth, low, high, windowZ: z, slope: Math.tan(sunUp) }
}

/**
 * How many metres of sunbeam a line of sight passes through, looking from
 * `origin` along `direction` (one metre long). Thick through the middle, thin
 * at the edges: the glow follows this, so the beam fades softly at its sides.
 * The light's shader (Sunlight.tsx) does the same sums for every pixel.
 */
export function beamSpan(origin: Point, direction: Point): number {
  const { halfWidth, low, high, windowZ, slope } = beamShape()
  let enter = 0
  let leave = Infinity
  /** Keeps the stretch of the line where `start + rate × distance` stays between min and max. */
  const keepBetween = (start: number, rate: number, min: number, max: number) => {
    if (Math.abs(rate) < 1e-9) {
      if (start < min || start > max) leave = -1
      return
    }
    const first = (min - start) / rate
    const second = (max - start) / rate
    enter = Math.max(enter, Math.min(first, second))
    leave = Math.min(leave, Math.max(first, second))
  }
  const [ox, oy, oz] = origin
  const [dx, dy, dz] = direction
  // Left and right of the window.
  keepBetween(ox, dx, -halfWidth, halfWidth)
  // In front of the window.
  keepBetween(oz, dz, windowZ, Infinity)
  // Between the sill and the arch, traced back to the window along the sun's slant.
  keepBetween(oy + slope * (oz - windowZ), dy + slope * dz, low, high)
  // Above the floor.
  keepBetween(oy, dy, 0, Infinity)
  return Math.max(0, leave - enter)
}

/** The soft column of light falling from the round window into the middle. */
export const SKYLIGHT = {
  top: OCULUS.position[1],
  topRadius: OCULUS.radius * 0.85,
  bottomRadius: 3.4,
}

/** The round reading table in the middle of the hall, and how close you can walk to it. */
export const CENTRE_TABLE = {
  radius: 1.4,
  height: 0.78,
  /** The chairs' distance from the middle. */
  chairDistance: 1.75,
  /** How close to the middle you can walk: just outside the chairs' backs. */
  clearance: 2.2,
}

/** The six chairs around the table, evenly spaced, each facing the middle. */
export function chairPlaces(): { position: Point; rotationY: number }[] {
  return Array.from({ length: 6 }, (_, index) => {
    const degrees = 30 + index * 60
    const [x, z] = compassPoint(degrees, CENTRE_TABLE.chairDistance)
    return { position: [x, 0, z], rotationY: facingCentre(degrees) }
  })
}

/** Stops a walker going through the bookcases or the table and chairs in the middle. */
export function keepInsideHall([x, z]: [number, number]): [number, number] {
  const limit = HALL.radius - HALL.bookcaseDepth - 0.35
  const distance = Math.hypot(x, z)
  if (distance > limit) return [(x / distance) * limit, (z / distance) * limit]
  if (distance < CENTRE_TABLE.clearance) {
    // Right in the middle there's no direction to push, so step back towards the entrance.
    if (distance < 1e-6) return [0, CENTRE_TABLE.clearance]
    return [(x / distance) * CENTRE_TABLE.clearance, (z / distance) * CENTRE_TABLE.clearance]
  }
  return [x, z]
}

export interface WalkKeys {
  forward?: boolean
  back?: boolean
  left?: boolean
  right?: boolean
}

/**
 * Moves a walker for `seconds` with the keys held, facing `yaw`
 * (0 faces the big window; turning left makes it bigger).
 */
export function walk(
  [x, z]: [number, number],
  keys: WalkKeys,
  yaw: number,
  seconds: number,
): [number, number] {
  const ahead = (keys.forward ? 1 : 0) - (keys.back ? 1 : 0)
  const sideways = (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
  if (ahead === 0 && sideways === 0) return [x, z]
  const size = Math.hypot(ahead, sideways)
  const step = (HALL.walkSpeed * seconds) / size
  const moveX = (-Math.sin(yaw) * ahead + Math.cos(yaw) * sideways) * step
  const moveZ = (-Math.cos(yaw) * ahead - Math.sin(yaw) * sideways) * step
  return keepInsideHall([x + moveX, z + moveZ])
}
