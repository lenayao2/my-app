import * as THREE from 'three'
import { HALL } from './hallLayout'

/*
 * The old map hanging above the door: where it goes, and its picture, an
 * imaginary world drawn on worn parchment. The picture is worked out pixel by
 * pixel in code (not on a canvas, which Safari speckles with colour noise).
 */

const MAP_RADIUS = HALL.radius - 0.04
const MAP_WIDTH = 3.3
/**
 * Where the map hangs: above the door, centred on it, curving with the round
 * wall just in front of it. Its width is measured along the curve.
 */
export const MAP_PLACE = {
  degrees: 180,
  width: MAP_WIDTH,
  height: 2.45,
  /** The height of its bottom edge; the door's top is at 3.8 m. */
  bottom: 4.4,
  /** How far from the middle: just in front of the round wall. */
  radius: MAP_RADIUS,
  /** How far round the wall it reaches either side of the door, in compass degrees. */
  halfAngleDegrees: ((MAP_WIDTH / MAP_RADIUS / 2) * 180) / Math.PI,
}

type Colour = [number, number, number]

/** A steady pseudo-random number from 0 to 1 for a grid point. */
function hash(x: number, y: number, seed: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return value - Math.floor(value)
}

/** Smooth noise from 0 to 1. */
function noise(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const top = hash(x0, y0, seed) + (hash(x0 + 1, y0, seed) - hash(x0, y0, seed)) * sx
  const bottom = hash(x0, y0 + 1, seed) + (hash(x0 + 1, y0 + 1, seed) - hash(x0, y0 + 1, seed)) * sx
  return top + (bottom - top) * sy
}

/** Layers of noise, coarse to fine (0 to 1). */
function layered(x: number, y: number, seed: number): number {
  let total = 0
  let weight = 0
  for (let layer = 0; layer < 5; layer += 1) {
    const strength = 0.5 ** layer
    total += noise(x * 2 ** layer, y * 2 ** layer, seed + layer) * strength
    weight += strength
  }
  return total / weight
}

function mix(a: Colour, b: Colour, amount: number): Colour {
  const t = Math.min(1, Math.max(0, amount))
  return [0, 1, 2].map((index) => a[index] + (b[index] - a[index]) * t) as Colour
}

const SEA: Colour = [226, 210, 174]
const LAND: Colour = [196, 170, 118]
const INK: Colour = [86, 58, 34]
const AGED_EDGE: Colour = [120, 90, 55]
/** The land starts where the "height" of the imaginary world passes this. */
const SHORE = 0.52
const ROSE: [number, number] = [0.84, 0.78]

/** How the imaginary world rises: noise, lower towards the map's edges so the land sits in the middle. */
function elevation(u: number, v: number, aspect: number): number {
  const fromMiddle = Math.hypot((u - 0.45) * 1.1, (v - 0.48) / aspect)
  return layered(u * 3.2, (v * 3.2) / aspect, 7) + 0.25 - fromMiddle * 0.55
}

/** True if (u, v) is on the compass rose's lines: a ring, the four main points, and the diagonals. */
function onRose(u: number, v: number, aspect: number): boolean {
  const dx = u - ROSE[0]
  const dy = (v - ROSE[1]) / aspect
  const out = Math.hypot(dx, dy)
  const ring = Math.abs(out - 0.055) < 0.004
  const across = Math.abs(dx) < 0.004 && Math.abs(dy) < 0.085
  const down = Math.abs(dy) < 0.004 && Math.abs(dx) < 0.085
  const diagonal = Math.abs(Math.abs(dx) - Math.abs(dy)) < 0.004 && out < 0.05
  return ring || across || down || diagonal
}

/** True if (u, v) is on one of the small mountain marks scattered over the high ground. */
function onMountain(u: number, v: number, aspect: number): boolean {
  const cell = 0.045
  const cx = Math.floor(u / cell)
  const cy = Math.floor(v / (cell * aspect))
  const middleU = (cx + 0.5) * cell
  const middleV = (cy + 0.5) * cell * aspect
  if (elevation(middleU, middleV, aspect) < SHORE + 0.13 || hash(cx, cy, 51) < 0.35) return false
  // A small "^": two strokes rising to a peak.
  const dx = (u - middleU) / cell
  const dy = (v - middleV) / (cell * aspect)
  return Math.abs(dy + 0.25 - Math.abs(dx) * 1.4) < 0.09 && Math.abs(dx) < 0.32
}

/** The map's picture, `width` × `height` pixels: rows from the top. */
export function mapPixels(width: number, height: number): Uint8Array {
  const aspect = height / width
  const pixels = new Uint8Array(width * height * 4)
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const u = (column + 0.5) / width
      const v = (row + 0.5) / height
      const rise = elevation(u, v, aspect)
      let colour = rise > SHORE ? LAND : SEA
      // Faint stains in the parchment (darkening every channel alike).
      const stain = (layered(u * 6, v * 6, 19) - 0.5) * 30
      colour = colour.map((value) => value + stain) as Colour
      if (Math.abs(rise - SHORE) < 0.012) colour = INK
      if (rise > SHORE && onMountain(u, v, aspect)) colour = INK
      if (onRose(u, v, aspect)) colour = INK
      // A double border line a little in from the edge.
      const toEdge = Math.min(u, 1 - u, v / aspect, (1 - v) / aspect)
      if (Math.abs(toEdge - 0.045) < 0.006 || Math.abs(toEdge - 0.062) < 0.003) colour = INK
      // Worn and darkened towards the edges and corners.
      const wear = Math.max(0, 1 - Math.min(u, 1 - u, v, 1 - v) / 0.12)
      colour = mix(colour, AGED_EDGE, wear * 0.5)
      pixels.set(colour.map((value) => Math.round(Math.min(255, Math.max(0, value)))).concat(255), (row * width + column) * 4)
    }
  }
  return pixels
}

/**
 * The map's picture as a texture for the curved strip it hangs on. Its rows
 * are flipped (pictures for 3D start from the bottom), and so are its columns:
 * seen from inside the round hall, the strip runs right to left.
 */
export function createMapTexture(): THREE.DataTexture {
  const width = 1024
  const height = 760
  const picture = mapPixels(width, height)
  const flipped = new Uint8Array(picture.length)
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const from = (row * width + column) * 4
      const to = ((height - 1 - row) * width + (width - 1 - column)) * 4
      flipped.set(picture.subarray(from, from + 4), to)
    }
  }
  const texture = new THREE.DataTexture(flipped, width, height, THREE.RGBAFormat)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}
