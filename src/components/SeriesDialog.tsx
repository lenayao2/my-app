import type { LibraryItem, Series, StatusLabels } from '../library'
import { CardCover } from './CardCover'
import { EditableName } from './EditableName'
import { useBackdropClose } from '../useBackdropClose'

interface SeriesDialogProps {
  series: Series
  /** The series' entries, in order. */
  entries: LibraryItem[]
  /** The entry whose cover the shelf shows. */
  coverId: string
  statusLabels: StatusLabels
  onClose: () => void
  onRename: (title: string) => void
  onOpenEntry: (item: LibraryItem) => void
  onMoveEntry: (itemId: string, direction: -1 | 1) => void
  onSetCover: (itemId: string) => void
  onTakeOut: (itemId: string) => void
  /** The shelf this part of the series is on. */
  shelfName: string
  /** The same story on other shelves: listed by shelf, to open or take out. */
  elsewhere: { shelfName: string; entries: LibraryItem[]; statusLabels: StatusLabels }[]
  onOpenElsewhere: (item: LibraryItem, statusLabels: StatusLabels) => void
}

/** A pop-up listing a series' entries, to open, reorder, or take out, and to rename the series. */
export function SeriesDialog({
  series,
  entries,
  coverId,
  statusLabels,
  onClose,
  onRename,
  onOpenEntry,
  onMoveEntry,
  onSetCover,
  onTakeOut,
  shelfName,
  elsewhere,
  onOpenElsewhere,
}: SeriesDialogProps) {
  const total = entries.length + elsewhere.reduce((count, part) => count + part.entries.length, 0)
  const spansShelves = elsewhere.length > 0
  const takeOutButton = (entry: LibraryItem) => (
    <button
      type="button"
      className="icon-button"
      aria-label={`Take ${entry.title} out of the series`}
      title="Take out of series"
      onClick={() => onTakeOut(entry.id)}
    >
      ×
    </button>
  )
  const openButton = (entry: LibraryItem, labels: StatusLabels, open: () => void) => (
    <button type="button" className="series-entry-open" aria-label={`Open ${entry.title}`} onClick={open}>
      <CardCover item={entry} className="cover series-entry-cover" />
      <span className="series-entry-title">{entry.title}</span>
      {entry.status !== undefined && (
        <span className={entry.status === 'planned' ? 'planned-tag' : 'series-entry-done'}>
          {labels[entry.status]}
        </span>
      )}
    </button>
  )

  const backdropClose = useBackdropClose(onClose)

  return (
    <div className="dialog-backdrop" {...backdropClose}>
      <div
        className="dialog series-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Series: ${series.title}`}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
      >
        <button
          type="button"
          className="icon-button dialog-close"
          aria-label="Close"
          autoFocus
          onClick={onClose}
        >
          ×
        </button>
        <EditableName name={series.title} label="series" headingLevel="h2" onRename={onRename} />
        <p className="dialog-hint">
          {spansShelves ? `${total} entries across ${elsewhere.length + 1} shelves.` : `${entries.length} entries.`}{' '}
          Click one to open it; the shelf shows the one whose Cover is lit.
        </p>
        {spansShelves && <h3 className="series-shelf-heading">On {shelfName}</h3>}
        <ol className="series-entries">
          {entries.map((entry, index) => (
            <li key={entry.id} className="series-entry">
              {openButton(entry, statusLabels, () => onOpenEntry(entry))}
              <div className="series-entry-actions">
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Move ${entry.title} earlier`}
                  title="Move earlier"
                  disabled={index === 0}
                  onClick={() => onMoveEntry(entry.id, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Move ${entry.title} later`}
                  title="Move later"
                  disabled={index === entries.length - 1}
                  onClick={() => onMoveEntry(entry.id, 1)}
                >
                  ↓
                </button>
                <button
                  type="button"
                  className="text-button series-cover-toggle"
                  aria-label={`Use ${entry.title} as cover`}
                  title={entry.id === coverId ? 'The shelf shows this cover' : 'Show this cover on the shelf'}
                  aria-pressed={entry.id === coverId}
                  onClick={() => onSetCover(entry.id)}
                >
                  Cover
                </button>
                {takeOutButton(entry)}
              </div>
            </li>
          ))}
        </ol>
        {elsewhere.map((part) => (
          <section key={part.shelfName}>
            <h3 className="series-shelf-heading">On {part.shelfName}</h3>
            <ol className="series-entries">
              {part.entries.map((entry) => (
                <li key={entry.id} className="series-entry">
                  {openButton(entry, part.statusLabels, () => onOpenElsewhere(entry, part.statusLabels))}
                  <div className="series-entry-actions">{takeOutButton(entry)}</div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  )
}
