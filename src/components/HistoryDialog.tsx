import { useState } from 'react'
import { timeAgo, type HistoryEntry } from '../history'
import { useBackdropClose } from '../useBackdropClose'

interface HistoryDialogProps {
  /** Newest first. */
  entries: HistoryEntry[]
  /** The newest change, if it can still be undone. */
  undoableId: string | undefined
  onUndo: () => void
  onClose: () => void
}

/** A pop-up listing every change from the last 30 days; only the newest can be undone. */
export function HistoryDialog({ entries, undoableId, onUndo, onClose }: HistoryDialogProps) {
  // The time the pop-up opened, so "5 min ago" doesn't shift while reading.
  const [now] = useState(Date.now)

  const backdropClose = useBackdropClose(onClose)

  return (
    <div className="dialog-backdrop" {...backdropClose}>
      <div
        className="dialog history-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="history-heading"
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
        <h2 id="history-heading">History</h2>
        <p className="dialog-hint">Last 30 days</p>
        {entries.length === 0 ? (
          <p className="history-empty">Nothing has changed yet. Your changes will show up here.</p>
        ) : (
          <ol className="history-list">
            {entries.map((entry) => (
              <li key={entry.id} className={entry.undone ? 'history-entry undone' : 'history-entry'}>
                <span className="history-text">{entry.text}</span>
                <span className="history-when">
                  {entry.undone && <span className="history-undone">undone · </span>}
                  {timeAgo(entry.at, now)}
                </span>
                {entry.id === undoableId && (
                  <button type="button" className="text-button" onClick={onUndo}>
                    Undo
                  </button>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  )
}
