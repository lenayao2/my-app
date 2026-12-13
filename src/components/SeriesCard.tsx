import type { LibraryItem, Series, StatusLabels } from '../library'
import { CardCover } from './CardCover'

interface SeriesCardProps {
  series: Series
  cover: LibraryItem
  entries: LibraryItem[]
  done: number
  statusLabels: StatusLabels
  onOpen: () => void
}

/**
 * A series on a shelf: one cover with a stack of cards behind it, the
 * series' name, and how far through it you are, like "2 / 4 watched".
 */
export function SeriesCard({ series, cover, entries, done, statusLabels, onOpen }: SeriesCardProps) {
  const hasStatus = entries.some((entry) => entry.status !== undefined)
  return (
    <div className="item-card series-card">
      <button
        type="button"
        className="cover-button series-stack"
        aria-label={`Open series ${series.title}`}
        onClick={onOpen}
      >
        <CardCover item={cover} className="cover" />
      </button>
      <div className="item-title-row">
        <p className="item-title">{series.title}</p>
      </div>
      <div className="item-meta-row">
        <span className="series-progress">
          {hasStatus
            ? `${done} / ${entries.length} ${statusLabels.done.toLowerCase()}`
            : `${entries.length} entries`}
        </span>
      </div>
    </div>
  )
}
