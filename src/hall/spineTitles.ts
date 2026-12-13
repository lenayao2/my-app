import type { HallBook } from './hallLayout'

/**
 * Book titles are painted onto a few shared sheets (one picture per sheet, a
 * narrow slot per book) so hundreds of spines still draw in one batch.
 */
export const SPINE_SLOT = {
  /** One book's slot, in pixels: tall and narrow like a spine. */
  width: 64,
  height: 512,
  sheetSize: 2048,
  /** How much of the slot's length the title may use. */
  room: 470,
  largestFont: 40,
  smallestFont: 22,
} as const

export const SPINE_FONT = 'Cinzel, Georgia, serif'

/** How wide some text is at a font size, in pixels. */
export type Measure = (text: string, size: number) => number

/**
 * The biggest size (up to the largest) at which the title fits along a spine.
 * If it won't fit even at the smallest size, it's cut short with "…".
 */
export function fitSpineTitle(title: string, measure: Measure): { text: string; size: number } {
  const { largestFont, smallestFont, room } = SPINE_SLOT
  const fullWidth = measure(title, largestFont)
  if (fullWidth <= room) return { text: title, size: largestFont }
  const size = Math.floor((largestFont * room) / fullWidth)
  if (size >= smallestFont) return { text: title, size }
  let kept = title.length
  while (kept > 1 && measure(`${title.slice(0, kept).trimEnd()}…`, smallestFont) > room) kept -= 1
  return { text: `${title.slice(0, kept).trimEnd()}…`, size: smallestFont }
}

/** Where book number `index` goes: which sheet, and the slot's top-left corner. */
export function atlasSlot(index: number): { sheet: number; x: number; y: number } {
  const perRow = SPINE_SLOT.sheetSize / SPINE_SLOT.width
  const perSheet = perRow * Math.floor(SPINE_SLOT.sheetSize / SPINE_SLOT.height)
  const onSheet = index % perSheet
  return {
    sheet: Math.floor(index / perSheet),
    x: (onSheet % perRow) * SPINE_SLOT.width,
    y: Math.floor(onSheet / perRow) * SPINE_SLOT.height,
  }
}

/** Paints every book's title onto sheets, reading top to bottom like a real spine. */
export function paintSpineSheets(books: HallBook[], sheets: HTMLCanvasElement[]): void {
  const contexts = sheets.map((sheet) => sheet.getContext('2d'))
  for (const context of contexts) context?.clearRect(0, 0, SPINE_SLOT.sheetSize, SPINE_SLOT.sheetSize)
  books.forEach((book, index) => {
    const slot = atlasSlot(index)
    const context = contexts[slot.sheet]
    if (!context) return
    const measure: Measure = (text, size) => {
      context.font = `700 ${size}px ${SPINE_FONT}`
      return context.measureText(text).width
    }
    const fitted = fitSpineTitle(book.title, measure)
    context.save()
    context.translate(slot.x + SPINE_SLOT.width / 2, slot.y + SPINE_SLOT.height / 2)
    context.rotate(Math.PI / 2)
    context.font = `700 ${fitted.size}px ${SPINE_FONT}`
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    // Gold on dark leather; dark brown on pale parchment.
    context.fillStyle = book.done ? '#ecd49a' : '#3a2814'
    context.fillText(fitted.text, 0, 0)
    context.restore()
  })
}

/** How many sheets the books need. */
export function sheetCount(bookCount: number): number {
  return bookCount === 0 ? 0 : atlasSlot(bookCount - 1).sheet + 1
}
