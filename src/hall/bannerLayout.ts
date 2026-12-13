import * as THREE from 'three'
import { HALL, type HallPlan } from './hallLayout'

/*
 * A banner over each bookcase, hanging from just below the dome over the top
 * two shelves, in its section's colour with a gold emblem: where each one
 * goes, and its picture, worked out pixel by pixel in code.
 */

export type Emblem = 'eye' | 'book' | 'die' | 'brush' | 'none'

/** The banners' size and where they hang, in metres. */
export const BANNER = {
  width: 0.9,
  length: 2,
  /** The height of the rod it hangs from: just below where the dome starts. */
  top: HALL.wallHeight - 0.25,
  /** How far from the middle: just in front of the bookcase's moulded top. */
  distance: HALL.radius - HALL.bookcaseDepth - 0.3,
}

/** How far from the middle each bookcase's name plaque stands: just in front of its banner. */
export const NAME_PLAQUE_DISTANCE = HALL.radius - HALL.bookcaseDepth - 0.36

/** Each section's emblem and colour; a section Lena made themself gets a plain banner. */
const LOOKS: { match: string; emblem: Emblem; colour: string }[] = [
  { match: 'watch', emblem: 'eye', colour: '#6b1c1f' },
  { match: 'read', emblem: 'book', colour: '#1f4a2c' },
  { match: 'game', emblem: 'die', colour: '#1f2f55' },
  { match: 'art', emblem: 'brush', colour: '#45255a' },
]
const PLAIN = { emblem: 'none' as const, colour: '#4a3a22' }

export interface BannerPlace {
  name: string
  degrees: number
  emblem: Emblem
  colour: string
}

/** One banner per bookcase, centred over its widest stretch (where its name plaque is). */
export function bannerPlaces(plan: HallPlan): BannerPlace[] {
  return plan.bookcases
    .filter((bookcase) => bookcase.pieces.length > 0)
    .map((bookcase) => {
      const widest = bookcase.pieces.reduce((best, piece) =>
        piece.endDeg - piece.startDeg > best.endDeg - best.startDeg ? piece : best,
      )
      const name = bookcase.name.toLowerCase()
      const look = LOOKS.find((each) => name.includes(each.match)) ?? PLAIN
      return {
        name: bookcase.name,
        degrees: (widest.startDeg + widest.endDeg) / 2,
        emblem: look.emblem,
        colour: look.colour,
      }
    })
}

type Colour = [number, number, number]

const GOLD: Colour = [196, 156, 72]
/** How deep the swallowtail notch is, as a share of the banner's length. */
const NOTCH = 0.12

function hexColour(hex: string): Colour {
  const value = parseInt(hex.slice(1), 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

/**
 * True if the point (x, y), in metres from the emblem's middle (y downwards),
 * is on the emblem's gold lines.
 */
function onEmblem(emblem: Emblem, x: number, y: number): boolean {
  const near = (value: number, target: number, width: number) => Math.abs(value - target) < width
  switch (emblem) {
    case 'eye': {
      const lid = 0.09 * (1 - (x / 0.17) ** 2)
      const lids = Math.abs(x) < 0.17 && near(Math.abs(y), lid, 0.012)
      const out = Math.hypot(x, y)
      return lids || near(out, 0.05, 0.011) || out < 0.022
    }
    case 'book': {
      const side = Math.abs(x)
      const top = -0.08 + 0.025 * (side / 0.15)
      const inPage = side > 0.01 && side < 0.15 && y > top && y < 0.09
      const outline =
        (side < 0.155 && side > 0.005 && (near(y, top, 0.011) || near(y, 0.09, 0.011))) ||
        (near(side, 0.15, 0.011) && y > top && y < 0.09)
      const spine = side < 0.01 && y > -0.08 && y < 0.09
      const lines = inPage && side > 0.035 && side < 0.12 && [-0.03, 0.01, 0.05].some((line) => near(y, line, 0.005))
      return outline || spine || lines
    }
    case 'die': {
      const edge = Math.max(Math.abs(x), Math.abs(y))
      const pips: [number, number][] = [
        [0, 0],
        [-0.06, -0.06],
        [0.06, -0.06],
        [-0.06, 0.06],
        [0.06, 0.06],
      ]
      return near(edge, 0.11, 0.013) || pips.some(([px, py]) => Math.hypot(x - px, y - py) < 0.022)
    }
    case 'brush': {
      // A handle running down to the right, a band, and a rounded tuft of bristles.
      const along = (x + 0.12) * 0.7071 + (y + 0.13) * 0.7071
      const across = Math.abs((x + 0.12) * 0.7071 - (y + 0.13) * 0.7071)
      const handle = along > 0 && along < 0.25 && across < 0.016
      const band = along >= 0.25 && along < 0.29 && across < 0.026
      const tuft = Math.hypot(x - 0.1, y - 0.1) < 0.045
      return handle || band || tuft
    }
    case 'none':
      return false
  }
}

/**
 * A banner's picture, `width` × `height` pixels, rows from the top: cloth in
 * its colour with a faint weave, a gold border, a gold emblem in the lower
 * half, and a forked (swallowtail) bottom, see-through in the notch.
 */
export function bannerPixels(emblem: Emblem, colour: string, width: number, height: number): Uint8Array {
  const cloth = hexColour(colour)
  const pixels = new Uint8Array(width * height * 4)
  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const u = (column + 0.5) / width
      const v = (row + 0.5) / height
      const at = (row * width + column) * 4
      // The swallowtail: a V cut up into the bottom edge.
      const intoNotch = (v - (1 - NOTCH)) / NOTCH
      const notchHalf = intoNotch * 0.5
      if (intoNotch > 0 && Math.abs(u - 0.5) < notchHalf) {
        pixels.set([0, 0, 0, 0], at)
        continue
      }
      // A faint woven texture in the cloth.
      const weave = (Math.sin(column * 2.1) * Math.sin(row * 2.3) + 1) * 4
      let colourHere: Colour = cloth.map((value) => value - weave) as Colour
      const toSide = Math.min(u, 1 - u)
      const toTop = v * (height / width)
      const toNotch = intoNotch > 0 ? Math.abs(Math.abs(u - 0.5) - notchHalf) : 1
      const toBottom = (1 - v) * (height / width)
      const border =
        (toSide > 0.025 && toSide < 0.07) ||
        (toTop > 0.025 && toTop < 0.07) ||
        (toNotch < 0.035 && intoNotch > 0) ||
        (toBottom < 0.04 && intoNotch <= 0)
      if (border) colourHere = GOLD
      if (toSide <= 0.025 || toTop <= 0.025) colourHere = cloth.map((value) => value * 0.6) as Colour
      // The emblem, centred a little below the middle (the name plaque hangs above it).
      const x = (u - 0.5) * BANNER.width
      const y = (v - 0.66) * BANNER.length
      if (onEmblem(emblem, x, y)) colourHere = GOLD
      pixels.set([...colourHere.map((value) => Math.round(Math.min(255, Math.max(0, value)))), 255], at)
    }
  }
  return pixels
}

/** A banner's picture as a texture (rows flipped, since pictures for 3D start from the bottom). */
export function createBannerTexture(emblem: Emblem, colour: string): THREE.DataTexture {
  const width = 192
  const height = 428
  const fromTop = bannerPixels(emblem, colour, width, height)
  const fromBottom = new Uint8Array(fromTop.length)
  const rowLength = width * 4
  for (let row = 0; row < height; row += 1) {
    fromBottom.set(fromTop.subarray(row * rowLength, (row + 1) * rowLength), (height - 1 - row) * rowLength)
  }
  const texture = new THREE.DataTexture(fromBottom, width, height, THREE.RGBAFormat)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}
