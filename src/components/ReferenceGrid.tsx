import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ReferenceImage } from '../library'

/** The narrowest a column gets, and the most columns shown. */
const MIN_COLUMN_WIDTH = 180
const MAX_COLUMNS = 4
const GAP = 12

/** How tall an image is for its width; square until its shape is known. */
function heightForWidth(image: ReferenceImage): number {
  return image.width && image.height ? image.height / image.width : 1
}

/**
 * Deals images into columns, each going to the shortest column so far, the
 * way Pinterest does. The same images always land in the same places.
 */
function arrangeInColumns(images: ReferenceImage[], count: number): ReferenceImage[][] {
  const columns: ReferenceImage[][] = Array.from({ length: count }, () => [])
  const heights = new Array<number>(count).fill(0)
  for (const image of images) {
    const shortest = heights.indexOf(Math.min(...heights))
    columns[shortest].push(image)
    heights[shortest] += heightForWidth(image)
  }
  return columns
}

interface ReferenceGridProps {
  images: ReferenceImage[]
  className: string
  renderCard: (image: ReferenceImage) => ReactNode
}

/**
 * A Pinterest-style grid laid out by the app rather than the browser's
 * columns, which Safari repaints badly while scrolling. Images keep their
 * own shapes, and as many columns fit as the width allows.
 */
export function ReferenceGrid({ images, className, renderCard }: ReferenceGridProps) {
  const grid = useRef<HTMLDivElement>(null)
  const [columnCount, setColumnCount] = useState(MAX_COLUMNS)

  useEffect(() => {
    const element = grid.current
    // Test browsers have no ResizeObserver; they keep the widest layout.
    if (element === null || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([entry]) => {
      const fits = Math.floor((entry.contentRect.width + GAP) / (MIN_COLUMN_WIDTH + GAP))
      setColumnCount(Math.min(MAX_COLUMNS, Math.max(1, fits)))
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div className={className} ref={grid}>
      {arrangeInColumns(images, columnCount).map((column, index) => (
        <ul key={index} className="reference-column">
          {column.map((image) => renderCard(image))}
        </ul>
      ))}
    </div>
  )
}
