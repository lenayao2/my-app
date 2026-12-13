import * as THREE from 'three'

/*
 * Textures for the walk-in library's materials: stone blocks, floor
 * flagstones, and a round rug. They're worked out pixel by pixel in code
 * (not painted on a canvas, which Safari speckles with colour noise), and all
 * but the rug repeat seamlessly so they can be tiled across big surfaces.
 */

type Colour = [number, number, number]

/** A steady pseudo-random number from 0 to 1 for a grid point. */
function hash(x: number, y: number, seed: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453
  return value - Math.floor(value)
}

/**
 * Smooth noise from 0 to 1 at (u, v) in 0..1, built on a `cells` × `cells`
 * grid that wraps around, so the left edge matches the right and the top the bottom.
 */
function wrappingNoise(u: number, v: number, cells: number, seed: number): number {
  const x = u * cells
  const y = v * cells
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const at = (gx: number, gy: number) =>
    hash(((gx % cells) + cells) % cells, ((gy % cells) + cells) % cells, seed)
  const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * sx
  const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * sx
  return top + (bottom - top) * sy
}

/** Layers of wrapping noise, coarse to fine, for natural-looking variation (0 to 1). */
function layeredNoise(u: number, v: number, cells: number, seed: number): number {
  let total = 0
  let weight = 0
  for (let layer = 0; layer < 4; layer += 1) {
    const strength = 0.5 ** layer
    total += wrappingNoise(u, v, cells * 2 ** layer, seed + layer) * strength
    weight += strength
  }
  return total / weight
}

function mix(a: Colour, b: Colour, amount: number): Colour {
  const t = Math.min(1, Math.max(0, amount))
  return [0, 1, 2].map((index) => a[index] + (b[index] - a[index]) * t) as Colour
}

/** Fills a square picture, one pixel at a time, from its position (0 to 1 across and down). */
function picture(size: number, colourAt: (u: number, v: number) => [...Colour, number]) {
  const pixels = new Uint8Array(size * size * 4)
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const values = colourAt((column + 0.5) / size, (row + 0.5) / size)
      pixels.set(values.map((value) => Math.round(Math.min(255, Math.max(0, value)))), (row * size + column) * 4)
    }
  }
  return pixels
}

/** How close (u, v) is to the nearest grid line of a grid `count` lines across, in cells. */
function toNearestLine(position: number, count: number): number {
  const scaled = position * count
  return Math.abs(scaled - Math.round(scaled))
}

/** How much of a joint between stones covers this point: 1 in its middle, fading softly at its edges. */
function jointAmount(distance: number, halfWidth: number): number {
  const t = Math.min(1, Math.max(0, (distance - halfWidth * 0.5) / (halfWidth * 0.5)))
  return 1 - t * t * (3 - 2 * t)
}

/**
 * Wall stone: rows of blocks, each row shifted half a block, with darker
 * mortar between them and a slightly different shade for every block.
 */
export function stoneBlockPixels(size: number): Uint8Array {
  const rows = 4
  const columns = 3
  const mortar = 0.035
  return picture(size, (u, v) => {
    const row = Math.floor(v * rows) % rows
    const shifted = (u + (row % 2) * (0.5 / columns)) % 1
    const block = Math.floor(shifted * columns) % columns
    const joint = Math.max(
      jointAmount(toNearestLine(v, rows), (mortar * rows) / 2),
      jointAmount(toNearestLine(shifted, columns), (mortar * columns) / 2),
    )
    // Each block a slightly different shade, mottled and pitted like real stone.
    const blockShade = hash(block, row, 3) * 0.2
    const mottling = layeredNoise(u, v, 8, 21) * 0.4
    const pits = wrappingNoise(u, v, 64, 23) * 0.12
    const stone = mix([44, 41, 37], [80, 75, 68], 0.25 + blockShade + mottling + pits)
    return [...mix(stone, [32, 30, 28], joint * 0.85), 255]
  })
}

/** Floor flagstones: large worn grey stones in staggered rows, with dark joints. */
export function flagstonePixels(size: number): Uint8Array {
  const rows = 2
  const columns = 3
  const joint = 0.025
  return picture(size, (u, v) => {
    const row = Math.floor(v * rows) % rows
    const shifted = (u + (row % 2) * (0.5 / columns)) % 1
    const stoneIndex = Math.floor(shifted * columns) % columns
    const onJoint = Math.max(
      jointAmount(toNearestLine(v, rows), (joint * rows) / 2),
      jointAmount(toNearestLine(shifted, columns), (joint * columns) / 2),
    )
    // Worn smoother in places, with fine grit, and each stone its own shade.
    const stoneShade = hash(stoneIndex, row, 9) * 0.25
    const wear = layeredNoise(u, v, 6, 31) * 0.45
    const grit = wrappingNoise(u, v, 96, 33) * 0.1
    const stone = mix([40, 37, 34], [76, 72, 66], 0.15 + stoneShade + wear + grit)
    return [...mix(stone, [24, 22, 20], onJoint * 0.85), 255]
  })
}

const RUG_RED: Colour = [92, 24, 26]
const RUG_GOLD: Colour = [140, 108, 54]

/** A simple round rug: one deep red, with one gold ring near its edge. See-through outside it. */
export function rugPixels(size: number): Uint8Array {
  return picture(size, (u, v) => {
    const out = Math.hypot(u - 0.5, v - 0.5)
    if (out > 0.5) return [0, 0, 0, 0]
    const colour = out > 0.415 && out < 0.45 ? RUG_GOLD : RUG_RED
    // A woven texture, and gentle wear that fades the colour a little in places.
    const weave = layeredNoise(u, v, 16, 41) * 0.2
    const wear = layeredNoise(u, v, 4, 43) * 0.2
    return [...mix(mix(colour, [0, 0, 0], weave), [74, 58, 46], wear), 255]
  })
}

/** Turns worked-out pixels into a texture, repeating `repeat` times across a surface. */
function textureFrom(pixels: Uint8Array, size: number, repeat: [number, number] = [1, 1]) {
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.wrapT = THREE.RepeatWrapping
  texture.repeat.set(...repeat)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 8
  texture.needsUpdate = true
  return texture
}

export const createWallTexture = (repeat: [number, number]) =>
  textureFrom(stoneBlockPixels(256), 256, repeat)
export const createFloorTexture = (repeat: [number, number]) =>
  textureFrom(flagstonePixels(512), 512, repeat)
export const createRugTexture = () => textureFrom(rugPixels(512), 512)
