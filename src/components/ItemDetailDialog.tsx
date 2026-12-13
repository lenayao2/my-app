import { useEffect, useRef, useState } from 'react'
import {
  platformName,
  type ItemDetailChanges,
  type ItemStatus,
  type ItemSummary,
  type LibraryItem,
  type LinkChoice,
  type SeriesChoices,
  type StatusLabels,
} from '../library'
import { EditLinkField } from './EditLinkField'
import { EditableName } from './EditableName'
import { FavouriteButton } from './FavouriteButton'
import { StarInput } from './StarRating'
import { TypeCheckboxes } from './TypeCheckboxes'
import { CoverControls } from './CoverControls'
import { LinkAcrossShelves } from './LinkAcrossShelves'
import { useImagePaste } from '../useImagePaste'
import { shelfCoverUrl } from '../coverSizes'
import { useCoverUrl } from '../useImageUrl'
import { useBackdropClose } from '../useBackdropClose'

interface ItemDetailDialogProps {
  item: LibraryItem
  statusLabels: StatusLabels
  /** The types the item's shelf allows, e.g. Anime or Anime movie. */
  types: string[]
  /** True if the item can have several of them, like a game's genres. */
  multipleTypes: boolean
  onClose: () => void
  onSetStatus: (status: ItemStatus) => void
  onSetRating: (rating: number | undefined) => void
  onToggleFavourite: () => void
  onSetNote: (note: string) => void
  onRename: (title: string) => void
  onEditDetails: (changes: ItemDetailChanges) => void
  /** Keeps an uploaded, dropped, or pasted picture as the cover. */
  onUploadCover: (file: File) => void
  /** The name of the series the item is in, if any. */
  seriesName?: string
  /** Series on the item's shelf it could join, then items it could start a series with. */
  seriesChoices: SeriesChoices
  /** Adds the item to a series, or starts one with another item (by id). */
  onAddToSeries: (targetId: string) => void
  /** Series and loose items on other shelves this could be linked with. */
  linkChoices: LinkChoice[]
  onLinkAcrossShelves: (targetId: string) => void
  onLeaveSeries: () => void
  /** Finds what an item without a saved summary is about; missing where there's no database to ask. */
  onLookUpSummary?: () => Promise<ItemSummary | undefined>
  onSaveSummary: (summary: ItemSummary) => void
}

/**
 * A pop-up with an item's details: its cover, title, type, status, rating,
 * notes, and link, each of which can be changed here.
 */
export function ItemDetailDialog({
  item,
  statusLabels,
  types,
  multipleTypes,
  onClose,
  onSetStatus,
  onSetRating,
  onToggleFavourite,
  onSetNote,
  onRename,
  onEditDetails,
  onUploadCover,
  seriesName,
  seriesChoices,
  onAddToSeries,
  linkChoices,
  onLinkAcrossShelves,
  onLeaveSeries,
  onLookUpSummary,
  onSaveSummary,
}: ItemDetailDialogProps) {
  const coverUrl = useCoverUrl(item)
  /**
   * A big cover (like a 2000×3000 TVmaze poster) took a moment to unpack, so
   * the pop-up opened with a pause. It now opens with the shelf's small copy,
   * already loaded, and swaps in the full cover once that has loaded.
   */
  const smallCover = shelfCoverUrl(coverUrl)
  const [loadedFull, setLoadedFull] = useState<string | null>(null)
  const shownCover = loadedFull === coverUrl ? coverUrl : smallCover
  /** The cover address that failed to load, so a new address gets a fresh try. */
  const [failedCover, setFailedCover] = useState<string | null>(null)
  const coverFailed = failedCover === shownCover
  useImagePaste(onUploadCover)
  // An item's own type stays offered even if the shelf no longer lists it.
  const typeChoices =
    item.type !== undefined && !types.includes(item.type) ? [item.type, ...types] : types
  /** Shows "Saved" once something has been typed in this pop-up. */
  const [noteSaved, setNoteSaved] = useState(false)

  const backdropClose = useBackdropClose(onClose)

  return (
    <div className="dialog-backdrop" {...backdropClose}>
      <div
        className="dialog item-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby="item-detail-heading"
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
        <div className="item-detail-body">
          <div
            className="item-detail-cover-column"
            title="Drop a picture on the cover to use it"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault()
              const file = Array.from(event.dataTransfer.files).find((dropped) =>
                dropped.type.startsWith('image/'),
              )
              if (file) onUploadCover(file)
            }}
          >
            {shownCover !== '' && !coverFailed ? (
              <img
                className="cover item-detail-cover"
                src={shownCover}
                alt={`Cover of ${item.title}`}
                onError={() => setFailedCover(shownCover)}
              />
            ) : (
              <div className="cover item-detail-cover cover-placeholder" aria-hidden="true">
                {item.title}
              </div>
            )}
            {shownCover !== coverUrl && (
              // Loads the full cover out of sight; it replaces the small copy when ready.
              <img
                className="cover-preload"
                src={coverUrl}
                alt=""
                aria-hidden="true"
                onLoad={() => setLoadedFull(coverUrl)}
              />
            )}
            <CoverControls
              noun="cover"
              link={item.coverUrl}
              hasPicture={item.coverImageId !== undefined || item.coverUrl !== ''}
              onUpload={onUploadCover}
              onSaveLink={(link) => onEditDetails({ coverUrl: link, coverImageId: '' })}
              onRemove={() => onEditDetails({ coverUrl: '', coverImageId: '' })}
            />
            <div className="detail-field">
              <span className="detail-label">Link</span>
              {item.link !== '' ? (
                <a
                  className="primary-button detail-link"
                  href={item.link}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open on {platformName(item.link)} ↗
                </a>
              ) : (
                <p className="detail-note">No link added.</p>
              )}
              <EditLinkField
                value={item.link}
                label="Link"
                buttonText="✎ Edit link"
                invalidMessage="Paste a web address starting with https://"
                onSave={(link) => onEditDetails({ link })}
              />
            </div>
          </div>
          <div className="item-detail-info">
            <EditableName
              name={item.title}
              label="title"
              headingLevel="h2"
              headingId="item-detail-heading"
              onRename={onRename}
            />
            <div className="item-detail-tagline">
              {multipleTypes ? (
                types.length > 0 && (
                  <TypeCheckboxes
                    types={types}
                    chosen={item.types ?? []}
                    onChange={(chosen) => onEditDetails({ types: chosen })}
                  />
                )
              ) : typeChoices.length > 1 ? (
                <select
                  className="item-detail-type-picker"
                  aria-label="Type"
                  value={item.type ?? typeChoices[0]}
                  onChange={(event) => onEditDetails({ type: event.target.value })}
                >
                  {typeChoices.map((type) => (
                    <option key={type}>{type}</option>
                  ))}
                </select>
              ) : (
                item.type && <p className="item-detail-type">{item.type}</p>
              )}
              <FavouriteButton item={item} onToggle={onToggleFavourite} variant="labelled" />
              {(item.summary !== undefined || onLookUpSummary !== undefined) && (
                <AboutButton
                  summary={item.summary}
                  onLookUp={onLookUpSummary}
                  onSave={onSaveSummary}
                />
              )}
            </div>

            {item.status !== undefined && (
              <div className="detail-field">
                <span className="detail-label">Status</span>
                <div className="segmented" role="group" aria-label="Status">
                  {(['done', 'planned'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      aria-pressed={item.status === status}
                      onClick={() => onSetStatus(status)}
                    >
                      {statusLabels[status]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {item.status !== undefined && (
              <div className="detail-field">
                <span className="detail-label">Your rating</span>
                {item.status === 'done' ? (
                  <StarInput rating={item.rating} onChange={onSetRating} />
                ) : (
                  <p className="detail-note">
                    You can rate it once it's marked “{statusLabels.done}”.
                  </p>
                )}
              </div>
            )}

            {(seriesName !== undefined ||
              linkChoices.length > 0 ||
              seriesChoices.series.length + seriesChoices.items.length > 0) && (
              <div className="detail-field">
                <span className="detail-label">Series</span>
                {seriesName !== undefined && (
                  <p className="detail-series">
                    Part of “{seriesName}”
                    <button
                      type="button"
                      className="text-button"
                      aria-label="Take out of series"
                      title="Take out of series"
                      onClick={onLeaveSeries}
                    >
                      Remove
                    </button>
                  </p>
                )}
                {seriesChoices.series.length + seriesChoices.items.length > 0 && (
                  <select
                    className="series-picker"
                    aria-label="Add to series"
                    value=""
                    onChange={(event) => onAddToSeries(event.target.value)}
                  >
                    <option value="" disabled>
                      {seriesName === undefined ? 'Add to series…' : 'Change series…'}
                    </option>
                    {seriesChoices.series.length > 0 && (
                      <optgroup label="Series on this shelf">
                        {seriesChoices.series.map((choice) => (
                          <option key={choice.id} value={choice.id}>
                            {choice.title}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {seriesChoices.items.length > 0 && (
                      <optgroup label="Start a series with">
                        {seriesChoices.items.map((choice) => (
                          <option key={choice.id} value={choice.id}>
                            {choice.title}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                )}
                {linkChoices.length > 0 && <LinkAcrossShelves choices={linkChoices} onLink={onLinkAcrossShelves} />}
              </div>
            )}

            <div className="detail-field detail-notes">
              <label className="detail-label" htmlFor="item-notes">
                My notes
              </label>
              <textarea
                id="item-notes"
                rows={4}
                placeholder="What did you think? Anything to remember before a rewatch…"
                value={item.note ?? ''}
                onChange={(event) => {
                  onSetNote(event.target.value)
                  setNoteSaved(true)
                }}
              />
              <span className="detail-note-status" aria-live="polite">
                {noteSaved && 'Saved'}
                {noteSaved && item.noteEditedAt !== undefined && ' · '}
                {item.noteEditedAt !== undefined &&
                  `Last edited ${new Date(item.noteEditedAt).toLocaleDateString(undefined, {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}`}
              </span>
            </div>

          </div>
        </div>
      </div>
    </div>
  )
}

interface AboutButtonProps {
  summary: ItemSummary | undefined
  onLookUp: (() => Promise<ItemSummary | undefined>) | undefined
  onSave: (summary: ItemSummary) => void
}

/**
 * An "About" button that opens a small panel with what the item is about,
 * over the pop-up rather than in it, so nothing moves. Clicking it again, or
 * anywhere else, closes it. An item with no saved summary is looked up once;
 * if none is found, Lena can write one, and edit her own later.
 */
function AboutButton({ summary, onLookUp, onSave }: AboutButtonProps) {
  const [open, setOpen] = useState(false)
  const [lookUp, setLookUp] = useState<'idle' | 'looking' | 'none' | 'failed'>('idle')
  /** The summary being written, or null when not writing. */
  const [draft, setDraft] = useState<string | null>(null)
  const wrapper = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const closeIfOutside = (event: MouseEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', closeIfOutside)
    return () => document.removeEventListener('mousedown', closeIfOutside)
  }, [open])

  const toggle = () => {
    setOpen(!open)
    setDraft(null)
    if (open || summary !== undefined || onLookUp === undefined || lookUp === 'looking') return
    setLookUp('looking')
    onLookUp()
      .then((found) => {
        if (found) onSave(found)
        setLookUp(found ? 'idle' : 'none')
      })
      .catch(() => setLookUp('failed'))
  }

  const save = () => {
    if (draft === null || draft.trim() === '') return
    onSave({ text: draft.trim(), source: 'you', mine: true })
    setDraft(null)
  }

  const writeLink = (label: string, ariaLabel: string) => (
    <button
      type="button"
      className="text-button about-write"
      aria-label={ariaLabel}
      onClick={() => setDraft(summary?.mine ? summary.text : '')}
    >
      {label}
    </button>
  )

  let body
  if (draft !== null) {
    body = (
      <>
        <textarea
          className="about-draft"
          aria-label="Summary"
          rows={5}
          autoFocus
          placeholder="What it's about, in your own words or pasted from the back cover"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <div className="about-actions">
          <button type="button" className="text-button" onClick={() => setDraft(null)}>
            Cancel
          </button>
          <button
            type="button"
            className="primary-button"
            aria-label="Save summary"
            disabled={draft.trim() === ''}
            onClick={save}
          >
            Save
          </button>
        </div>
      </>
    )
  } else if (summary !== undefined) {
    body = (
      <>
        <p>{summary.text}</p>
        <p className="summary-source">
          {summary.mine ? 'Written by you' : `From ${summary.source}`}
          {summary.mine && writeLink('Edit', 'Edit summary')}
        </p>
      </>
    )
  } else if (lookUp === 'looking') {
    body = <p className="summary-source">Looking it up…</p>
  } else {
    body = (
      <p className="summary-source">
        {lookUp === 'failed'
          ? "Couldn't look it up. Check the internet connection and try again."
          : 'No summary found.'}{' '}
        {writeLink('Write one', 'Write one')}
      </p>
    )
  }

  return (
    <div className="about" ref={wrapper}>
      <button type="button" className="text-button about-button" aria-expanded={open} onClick={toggle}>
        About
      </button>
      {open && (
        <div className="about-panel" role="note">
          {body}
        </div>
      )}
    </div>
  )
}
