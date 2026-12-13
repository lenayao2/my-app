import * as THREE from 'three'

/*
 * Soft glow pictures for the walk-in library's light. They're worked out pixel
 * by pixel here instead of painted on a canvas, because Safari's fingerprinting
 * protection adds random coloured noise to canvases, which showed up as red,
 * green, and dark smudges once these small pictures were stretched over the floor.
 */

type Colour = [number, number, number]

/** Goes from 0 to 1 between `from` and `to`. */
function ramp(value: number, from: number, to: number): number {
  return Math.min(1, Math.max(0, (value - from) / (to - from)))
}

function mix(a: Colour, b: Colour, amount: number): Colour {
  return [0, 1, 2].map((index) => a[index] + (b[index] - a[index]) * amount) as Colour
}

/** Fills a square picture, one pixel at a time, from its position (0 to 1 across and up). */
function picture(size: number, colourAt: (x: number, y: number) => [...Colour, number]) {
  const pixels = new Uint8Array(size * size * 4)
  for (let row = 0; row < size; row += 1) {
    for (let column = 0; column < size; column += 1) {
      const values = colourAt((column + 0.5) / size, (row + 0.5) / size)
      pixels.set(values.map(Math.round), (row * size + column) * 4)
    }
  }
  return pixels
}

/** A round white glow: solid in the middle, fading to nothing at its edge. */
export function softDiscPixels(size: number): Uint8Array {
  return picture(size, (x, y) => {
    const out = Math.hypot(x - 0.5, y - 0.5) / 0.5
    const strength = out < 0.6 ? 1 - 0.4 * (out / 0.6) : 0.6 * (1 - ramp(out, 0.6, 1))
    return [255, 255, 255, 255 * strength]
  })
}

/** Rises smoothly from 0 at one edge to 1 in the middle and back to 0, with no flat band. */
function bell(position: number): number {
  const towardsMiddle = 1 - Math.abs(2 * position - 1)
  return towardsMiddle * towardsMiddle * (3 - 2 * towardsMiddle)
}

/** A white patch of light that fades gradually from its middle, so no edge shows. */
export function softPatchPixels(size: number): Uint8Array {
  return picture(size, (x, y) => [255, 255, 255, 255 * bell(x) * bell(y)])
}

const DAYLIGHT_MIDDLE: Colour = [255, 253, 247]
const DAYLIGHT_HALFWAY: Colour = [253, 240, 210]
const DAYLIGHT_EDGE: Colour = [232, 197, 138]

/** Daylight in a window: brightest a little below the middle, warmer towards the edges. */
export function daylightPixels(size: number): Uint8Array {
  return picture(size, (x, y) => {
    const out = Math.min(1, Math.hypot(x - 0.5, y - 0.45) / 0.58)
    const colour =
      out < 0.55
        ? mix(DAYLIGHT_MIDDLE, DAYLIGHT_HALFWAY, out / 0.55)
        : mix(DAYLIGHT_HALFWAY, DAYLIGHT_EDGE, (out - 0.55) / 0.45)
    return [...colour, 255]
  })
}

/** Turns worked-out pixels into a picture the 3D scene can use, smooth when stretched. */
function textureFrom(pixels: Uint8Array, size: number): THREE.DataTexture {
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.needsUpdate = true
  return texture
}

export function createDaylightTexture() {
  return textureFrom(daylightPixels(256), 256)
}

export function createSoftDisc() {
  return textureFrom(softDiscPixels(128), 128)
}

export function createSoftPatch() {
  return textureFrom(softPatchPixels(128), 128)
}
