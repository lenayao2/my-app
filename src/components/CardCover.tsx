import { useState } from 'react'
import { shelfCoverUrl } from '../coverSizes'
import { useCoverUrl } from '../useImageUrl'
import type { LibraryItem } from '../library'

interface CardCoverProps {
  item: LibraryItem
  className: string
}

/** An item's small cover, or its title on a plain tile if it has none or it fails to load. */
export function CardCover({ item, className }: CardCoverProps) {
  const coverUrl = shelfCoverUrl(useCoverUrl(item))
  /** The cover address that failed to load, so a new cover gets a fresh try. */
  const [failedCover, setFailedCover] = useState<string | null>(null)

  if (coverUrl === '' || failedCover === coverUrl) {
    return (
      <div className={`${className} cover-placeholder`} aria-hidden="true">
        {item.title}
      </div>
    )
  }
  return (
    <img
      className={className}
      src={coverUrl}
      alt={`Cover of ${item.title}`}
      // Covers far down a shelf load only when scrolled near, and decode without blocking clicks.
      loading="lazy"
      decoding="async"
      draggable={false}
      onError={() => setFailedCover(coverUrl)}
    />
  )
}
