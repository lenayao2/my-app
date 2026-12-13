// Working out a reference image's main colours, so Lena can find "the one
// that was mostly blue". Every pixel is sorted into a colour family people
// name (blue, brown, grey…), and the families covering the most of the image
// are kept, each with its average colour.

export type ColourFamily =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'teal'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'brown'
  | 'black'
  | 'grey'
  | 'white'

/** The families in the order the swatches are shown, each with a colour to draw it in. */
export const COLOUR_FAMILIES: { family: ColourFamily; name: string; swatch: string }[] = [
  { family: 'red', name: 'Red', swatch: '#d64545' },
  { family: 'orange', name: 'Orange', swatch: '#e8913a' },
  { family: 'yellow', name: 'Yellow', swatch: '#e8d23a' },
  { family: 'green', name: 'Green', swatch: '#4f9d4f' },
  { family: 'teal', name: 'Teal', swatch: '#2f9c9c' },
  { family: 'blue', name: 'Blue', swatch: '#3c6fd1' },
  { family: 'purple', name: 'Purple', swatch: '#8a4fc7' },
  { family: 'pink', name: 'Pink', swatch: '#e070b0' },
  { family: 'brown', name: 'Brown', swatch: '#7a4e2a' },
  { family: 'black', name: 'Black', swatch: '#151515' },
  { family: 'grey', name: 'Grey', swatch: '#8c8c8c' },
  { family: 'white', name: 'White', swatch: '#f4f1ea' },
]

export function colourName(family: ColourFamily): string {
  return COLOUR_FAMILIES.find((entry) => entry.family === family)?.name ?? family
}

/** One of an image's main colours: its family, how much of the image it covers, and its average. */
export interface ImageColour {
  family: ColourFamily
  /** From 0 to 1, rounded to hundredths. */
  share: number
  /** The average colour of those pixels, like "#1428c8". */
  hex: string
}

/** The colour family a pixel belongs to, judged by its lightness, colourfulness, and hue. */
export function colourFamilyOf(r: number, g: number, b: number): ColourFamily {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const lightness = (max + min) / 2
  const spread = max - min
  const saturation = spread === 0 ? 0 : spread / (1 - Math.abs(2 * lightness - 1))

  if (lightness < 0.12) return 'black'
  if (lightness > 0.92) return 'white'
  if (saturation < 0.15) return lightness > 0.8 ? 'white' : 'grey'

  let hue: number
  if (max === r / 255) hue = (((g - b) / 255 / spread) % 6) * 60
  else if (max === g / 255) hue = ((b - r) / 255 / spread + 2) * 60
  else hue = ((r - g) / 255 / spread + 4) * 60
  if (hue < 0) hue += 360

  if (hue >= 10 && hue < 45 && lightness < 0.4) return 'brown'
  if (hue < 15 || hue >= 345) return 'red'
  if (hue < 40) return 'orange'
  if (hue < 70) return 'yellow'
  if (hue < 160) return 'green'
  if (hue < 195) return 'teal'
  if (hue < 255) return 'blue'
  if (hue < 290) return 'purple'
  return 'pink'
}

/** Colours covering less than this share of an image aren't counted as main colours. */
const MIN_SHARE = 0.08
const MAX_COLOURS = 5

const toHex = (value: number) => Math.round(value).toString(16).padStart(2, '0')

/** An image's main colours from its pixels (red, green, blue, alpha, repeating), largest first. */
export function paletteFromPixels(pixels: Uint8ClampedArray): ImageColour[] {
  const families = new Map<ColourFamily, { count: number; r: number; g: number; b: number }>()
  let counted = 0
  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 128) continue // See-through pixels aren't part of the picture.
    const [r, g, b] = [pixels[index], pixels[index + 1], pixels[index + 2]]
    const family = colourFamilyOf(r, g, b)
    const totals = families.get(family) ?? { count: 0, r: 0, g: 0, b: 0 }
    families.set(family, {
      count: totals.count + 1,
      r: totals.r + r,
      g: totals.g + g,
      b: totals.b + b,
    })
    counted++
  }
  if (counted === 0) return []
  return [...families.entries()]
    .map(([family, { count, r, g, b }]) => ({
      family,
      share: Math.round((count / counted) * 100) / 100,
      hex: `#${toHex(r / count)}${toHex(g / count)}${toHex(b / count)}`,
    }))
    .filter((colour) => colour.share >= MIN_SHARE)
    .sort((first, second) => second.share - first.share)
    .slice(0, MAX_COLOURS)
}

/** How small a copy of the image is looked at; plenty for its main colours, and quick. */
const SAMPLE_SIZE = 32

/**
 * Works out a loaded picture's main colours by drawing a tiny copy of it.
 * Undefined where the browser can't (as in tests).
 */
export function coloursOfImage(image: HTMLImageElement): ImageColour[] | undefined {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = SAMPLE_SIZE
    canvas.height = SAMPLE_SIZE
    const context = canvas.getContext('2d')
    if (context === null) return undefined
    context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
    return paletteFromPixels(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data)
  } catch {
    return undefined
  }
}
