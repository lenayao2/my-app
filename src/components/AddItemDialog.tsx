import { useRef, useState, type FormEvent } from 'react'
import {
  isWebUrl,
  seriesMatch,
  seriesMatchFromBooks,
  type ItemStatus,
  type LibraryItem,
  type ItemSummary,
  type NewItem,
  type Shelf,
  type StatusLabels,
} from '../library'
import { SOURCE_NAMES, searchSourceFor, type TitleMatch } from '../titleSearch'
import { FavouriteButton } from './FavouriteButton'
import { StarInput } from './StarRating'
import { fetchSeriesBooks, fetchSeriesClues, seriesMatchFromClues } from '../bookSeries'
import { findFranchise, type StoryElsewhere } from '../franchise'
import { fetchSummary } from '../summaries'
import { MIN_QUERY_LENGTH, TitleSuggestions } from './TitleSuggestions'
import { TypeCheckboxes } from './TypeCheckboxes'
import { CoverUploadButton } from './CoverUploadButton'
import { useDismiss } from '../useDismiss'
import { useImagePaste } from '../useImagePaste'
import { useImageUrl } from '../useImageUrl'
import { useBackdropClose } from '../useBackdropClose'

/**
 * What kind of thing is being added:
 * - media: a show, book, or game, with a type (if the shelf has types) and a status
 * - artist: a name and picture; links and shelves are added on their page
 * - simple: a title, image, and link, like an art book on an artist's page
 */
export type AddItemMode = 'media' | 'artist' | 'simple'

interface AddItemDialogProps {
  shelf: Shelf
  mode: AddItemMode
  statusLabels: StatusLabels
  /**
   * seriesTargetId: the series (or item) the new one joins straight away, if ticked.
   * linkTargetId: the series (or item) on another shelf it's linked with, if ticked.
   */
  onAdd: (item: NewItem, seriesTargetId?: string, linkTargetId?: string) => void
  /** The other shelves a franchise is looked for on (the anime's manga, the novel's manhua). */
  otherShelves: Shelf[]
  onCancel: () => void
  /** Stores an uploaded cover picture, returning its id (undefined if it couldn't be kept). */
  onSaveImage: (file: File) => Promise<string | undefined>
  /** Something already in the library with this title, and where it is. */
  findSameTitle: (title: string) => { item: LibraryItem; where: string } | undefined
  /** Closes this form and opens an item already in the library. */
  onOpenExisting: (item: LibraryItem) => void
}

interface FormValues {
  title: string
  type: string
  /** On shelves where an item can have several types. */
  types: string[]
  status: ItemStatus
  coverUrl: string
  /** A cover picture uploaded in this form; replaces the cover link. */
  coverImageId: string | undefined
  link: string
  rating: number | undefined
  favourite: boolean
  note: string
}

interface FormErrors {
  title?: string
  coverUrl?: string
  link?: string
}

function validate(values: FormValues, mode: AddItemMode): FormErrors {
  const errors: FormErrors = {}
  if (values.title.trim() === '') {
    errors.title = mode === 'artist' ? 'Give them a name.' : 'Give it a title.'
  }
  if (values.coverUrl.trim() !== '' && !isWebUrl(values.coverUrl.trim())) {
    errors.coverUrl = 'Paste an image address starting with https://'
  }
  if (values.link.trim() !== '' && !isWebUrl(values.link.trim())) {
    errors.link = 'Paste a web address starting with https://'
  }
  return errors
}

/** A pop-up form for adding an item to a shelf. */
export function AddItemDialog({
  shelf,
  mode,
  statusLabels,
  onAdd,
  onCancel,
  onSaveImage,
  findSameTitle,
  onOpenExisting,
  otherShelves,
}: AddItemDialogProps) {
  const [values, setValues] = useState<FormValues>({
    title: '',
    // The last item's type, unless it was since removed from the shelf.
    type: shelf.types.find((type) => type === shelf.items.at(-1)?.type) ?? shelf.types[0] ?? '',
    types: [],
    status: shelf.newItemStatus ?? 'done',
    coverUrl: '',
    coverImageId: undefined,
    link: '',
    rating: undefined,
    favourite: false,
    note: '',
  })
  const [errors, setErrors] = useState<FormErrors>({})
  const [previewFailed, setPreviewFailed] = useState(false)
  /** The notes box stays tucked away until asked for, to keep quick adds simple. */
  const [writingNote, setWritingNote] = useState(false)
  /** The title last filled in from a match, so its suggestions don't reopen. */
  const [pickedTitle, setPickedTitle] = useState<string | null>(null)
  /** Suggestions float over the form, so they close when Lena moves on and reopen as she types. */
  const [suggestionsOpen, setSuggestionsOpen] = useState(true)
  const titleField = useRef<HTMLDivElement>(null)
  const searchSource = mode === 'media' ? searchSourceFor(shelf) : undefined
  /** True while suggestions (or "Searching…") can be on screen. */
  const suggestionsShowing =
    searchSource !== undefined &&
    suggestionsOpen &&
    values.title !== pickedTitle &&
    values.title.trim().length >= MIN_QUERY_LENGTH
  useDismiss(suggestionsShowing, titleField, () => setSuggestionsOpen(false))
  /** The series (or item) whose offer was ticked; a different match starts unticked. */
  const [joiningId, setJoiningId] = useState<string | null>(null)
  /** The books in a picked book's series (from Open Library), for the title it was picked as. */
  /** What a picked suggestion is about, for the title it was picked as. */
  const [pickedSummary, setPickedSummary] = useState<{
    forTitle: string
    /** Undefined once the database turned out to have nothing. */
    summary: ItemSummary | undefined
  } | null>(null)
  const [seriesBooks, setSeriesBooks] = useState<{ forTitle: string; titles: string[] } | null>(
    null,
  )
  /** A series found through the picked book's blurb or edition notes, or an anime or manga's franchise, for the title it was picked as. */
  const [cluedSeries, setCluedSeries] = useState<{
    forTitle: string
    match: { targetId: string; name: string } | undefined
  } | null>(null)
  /** Something on another shelf in the picked title's franchise, for the title it was picked as. */
  const [storyElsewhere, setStoryElsewhere] = useState<{ forTitle: string; story: StoryElsewhere | undefined } | null>(
    null,
  )
  /** The thing on another shelf whose offer was ticked. */
  const [linkingId, setLinkingId] = useState<string | null>(null)
  /** The picked suggestion's AniList entry, saved with it while the title is still the one picked. */
  const [pickedAniListId, setPickedAniListId] = useState<{ forTitle: string; id: number } | null>(null)
  /** The picked book's author, saved with it while the title is still the one picked. */
  const [pickedAuthor, setPickedAuthor] = useState<{ forTitle: string; author: string } | null>(null)

  const pickMatch = (match: TitleMatch) => {
    update({
      title: match.title,
      coverUrl: match.coverUrl,
      coverImageId: undefined,
      ...(match.type !== undefined && shelf.types.includes(match.type) ? { type: match.type } : {}),
    })
    setPickedTitle(match.title)
    setPickedAniListId(
      match.id.startsWith('anilist-') ? { forTitle: match.title, id: Number(match.id.slice('anilist-'.length)) } : null,
    )
    setPreviewFailed(false)
    fetchSummary(match)
      .then((summary) => setPickedSummary({ forTitle: match.title, summary }))
      .catch(() => {
        // Without a summary the form works as before; About can look it up later.
      })
    setPickedAuthor(match.author === undefined ? null : { forTitle: match.title, author: match.author })
    const { workKey } = match
    if (workKey !== undefined) {
      fetchSeriesBooks(workKey)
        .then((titles) => setSeriesBooks({ forTitle: match.title, titles }))
        .catch(() => {
          // No series offer without the list; the title-based one still works.
        })
      fetchSeriesClues({ workKey, title: match.title, author: match.author })
        .then((clues) => seriesMatchFromClues(shelf, match, clues))
        .then((found) => setCluedSeries({ forTitle: match.title, match: found }))
        .catch(() => {
          // Without clues there's simply no offer from them.
        })
    }
    // Web novels on a book shelf are asked about too: AniList knows their manhua and anime.
    const franchiseKind =
      searchSource === 'anime' || searchSource === 'manga' ? searchSource : searchSource === 'books' ? 'novel' : undefined
    if (franchiseKind !== undefined) {
      findFranchise({ here: franchiseKind === 'novel' ? undefined : shelf, elsewhere: otherShelves }, match, franchiseKind)
        .then((found) => {
          if (franchiseKind !== 'novel') setCluedSeries({ forTitle: match.title, match: found.here })
          setStoryElsewhere({ forTitle: match.title, story: found.elsewhere })
        })
        .catch(() => {
          // No franchise offer; the title-based one still works.
        })
    }
  }

  const update = (changes: Partial<FormValues>) =>
    setValues((current) => ({ ...current, ...changes }))

  /** The picked suggestion's summary, while the title is still the one picked. */
  const summaryLookedUp = pickedSummary?.forTitle === values.title
  const summary = summaryLookedUp ? pickedSummary.summary : undefined
  /** A series on this shelf the title seems to belong to, offered with a tick box. */
  const bookMatch =
    seriesBooks !== null && seriesBooks.forTitle === values.title
      ? seriesMatchFromBooks(shelf, values.title, seriesBooks.titles)
      : undefined
  const clueMatch = cluedSeries?.forTitle === values.title ? cluedSeries.match : undefined
  const match =
    mode === 'media' ? (bookMatch ?? clueMatch ?? seriesMatch(shelf, values.title)) : undefined
  const joining = match !== undefined && joiningId === match.targetId
  /** The story on another shelf, unless the series joined here is already part of it. */
  const storyOf = (shelves: Shelf[], id: string) =>
    shelves.flatMap((each) => each.series ?? []).find((series) => series.id === id || series.entryIds.includes(id))
      ?.franchiseId
  const elsewhereFound = storyElsewhere?.forTitle === values.title ? storyElsewhere.story : undefined
  const hereStory = match === undefined ? undefined : storyOf([shelf], match.targetId)
  const linkOffer =
    mode === 'media' &&
    elsewhereFound !== undefined &&
    (hereStory === undefined || hereStory !== storyOf(otherShelves, elsewhereFound.targetId))
      ? elsewhereFound
      : undefined
  const linking = linkOffer !== undefined && linkingId === linkOffer.targetId

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const found = validate(values, mode)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    const item: NewItem = {
      title: values.title,
      coverUrl: values.coverImageId ? '' : values.coverUrl,
      link: values.link,
      ...(values.coverImageId && { coverImageId: values.coverImageId }),
    }
    if (summary !== undefined) item.summary = summary
    if (pickedAuthor?.forTitle === values.title) item.author = pickedAuthor.author
    if (pickedAniListId?.forTitle === values.title) item.aniListId = pickedAniListId.id
    if (values.favourite) item.favourite = true
    if (mode === 'media') {
      item.status = values.status
      if (shelf.multipleTypes) item.types = values.types
      else if (shelf.types.length > 0) item.type = values.type
      if (values.status === 'done' && values.rating !== undefined) item.rating = values.rating
    }
    if (!isArtist && values.note.trim() !== '') {
      item.note = values.note
      item.noteEditedAt = Date.now()
    }
    onAdd(item, joining ? match?.targetId : undefined, linking ? linkOffer?.targetId : undefined)
  }

  const isArtist = mode === 'artist'
  const coverIsUrl = isWebUrl(values.coverUrl.trim())
  const sameTitle = findSameTitle(values.title)
  const uploadedCover = useImageUrl(values.coverImageId)
  const previewUrl = values.coverImageId ? uploadedCover : coverIsUrl ? values.coverUrl.trim() : ''

  /** Keeps an uploaded, dropped, or pasted picture as the cover, replacing any link. */
  const takeCoverPicture = async (file: File) => {
    const id = await onSaveImage(file)
    if (id === undefined) return
    update({ coverImageId: id, coverUrl: '' })
    setPreviewFailed(false)
  }
  useImagePaste((file) => void takeCoverPicture(file))

  const favouriteButton = (
    <FavouriteButton
      item={{ title: values.title.trim() || (isArtist ? 'them' : 'it'), favourite: values.favourite }}
      variant="labelled"
      onToggle={() => update({ favourite: !values.favourite })}
    />
  )

  const backdropClose = useBackdropClose(onCancel)

  return (
    <div className="dialog-backdrop" {...backdropClose}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-item-heading"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === 'Escape' && onCancel()}
        onSubmit={handleSubmit}
        noValidate
      >
        <h2 id="add-item-heading">Add to “{shelf.name}”</h2>
        <div className="dialog-body">
          <div className="dialog-fields">
            <div
              className="title-field"
              ref={titleField}
              onBlur={(event) => {
                // Tabbing on to another field closes them; a click is handled by useDismiss.
                const next = event.relatedTarget
                if (next !== null && !event.currentTarget.contains(next)) setSuggestionsOpen(false)
              }}
            >
              <label>
                {isArtist ? 'Name' : 'Title'}
                <input
                  value={values.title}
                  autoFocus
                  placeholder={
                    searchSource ? `Start typing to search ${SOURCE_NAMES[searchSource]}` : undefined
                  }
                  onChange={(event) => {
                    update({ title: event.target.value })
                    setSuggestionsOpen(true)
                  }}
                  onKeyDown={(event) => {
                    // Escape closes the suggestions first, and the whole form only once they're shut.
                    if (event.key === 'Escape' && suggestionsShowing) {
                      event.stopPropagation()
                      setSuggestionsOpen(false)
                    }
                  }}
                  aria-invalid={errors.title !== undefined}
                />
                {errors.title && <span className="field-error">{errors.title}</span>}
              </label>
              {searchSource && suggestionsShowing && (
                <TitleSuggestions source={searchSource} query={values.title} onPick={pickMatch} />
              )}
            </div>
            {sameTitle !== undefined && (
              <p className="duplicate-note" role="status">
                You already have <strong>{sameTitle.item.title}</strong> on {sameTitle.where}.{' '}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => onOpenExisting(sameTitle.item)}
                >
                  Open it
                </button>
              </p>
            )}
            {match !== undefined && (
              <label className="series-offer">
                <input
                  type="checkbox"
                  checked={joining}
                  onChange={(event) => setJoiningId(event.target.checked ? match.targetId : null)}
                />
                Add to the “{match.name}” series
              </label>
            )}
            {linkOffer !== undefined && (
              <label className="series-offer">
                <input
                  type="checkbox"
                  checked={linking}
                  onChange={(event) => setLinkingId(event.target.checked ? linkOffer.targetId : null)}
                />
                Link with “{linkOffer.name}” on {linkOffer.shelfName}
              </label>
            )}
            {mode === 'media' && shelf.multipleTypes && shelf.types.length > 0 && (
              <TypeCheckboxes
                types={shelf.types}
                chosen={values.types}
                onChange={(types) => update({ types })}
              />
            )}
            {mode === 'media' && (
              <div className="field-row">
                {!shelf.multipleTypes && shelf.types.length > 1 && (
                  <label>
                    Type
                    <select
                      value={values.type}
                      onChange={(event) => update({ type: event.target.value })}
                    >
                      {shelf.types.map((type) => (
                        <option key={type}>{type}</option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  Status
                  <select
                    value={values.status}
                    onChange={(event) => update({ status: event.target.value as ItemStatus })}
                  >
                    <option value="done">{statusLabels.done}</option>
                    <option value="planned">{statusLabels.planned}</option>
                  </select>
                </label>
                {favouriteButton}
              </div>
            )}
            {isArtist && <div className="field-row">{favouriteButton}</div>}
            {mode === 'media' && values.status === 'done' && (
              <div className="rating-field">
                <span>
                  Your rating <span className="optional">(optional)</span>
                </span>
                <StarInput rating={values.rating} onChange={(rating) => update({ rating })} />
              </div>
            )}
            <label>
              {isArtist ? 'Picture link' : 'Cover image link'}{' '}
              <span className="optional">(optional)</span>
              <input
                value={values.coverUrl}
                placeholder="Right-click an image → Copy Image Address"
                onChange={(event) => {
                  update({ coverUrl: event.target.value, coverImageId: undefined })
                  setPreviewFailed(false)
                }}
                aria-invalid={errors.coverUrl !== undefined}
              />
              {errors.coverUrl && <span className="field-error">{errors.coverUrl}</span>}
            </label>
            <CoverUploadButton
              label={isArtist ? 'Upload picture' : 'Upload cover image'}
              onFile={(file) => void takeCoverPicture(file)}
            />
            {isArtist ? (
              <p className="dialog-hint">
                You can add their socials, portfolio, art books, and works on their page after
                adding them.
              </p>
            ) : (
              <label>
                Link <span className="optional">(optional — where to watch, read, or buy)</span>
                <input
                  value={values.link}
                  placeholder="https://"
                  onChange={(event) => update({ link: event.target.value })}
                  aria-invalid={errors.link !== undefined}
                />
                {errors.link && <span className="field-error">{errors.link}</span>}
              </label>
            )}
            {!isArtist &&
              (writingNote ? (
                <label>
                  My notes
                  <textarea
                    rows={3}
                    autoFocus
                    placeholder="What did you think? Anything to remember before a rewatch…"
                    value={values.note}
                    onChange={(event) => update({ note: event.target.value })}
                  />
                </label>
              ) : (
                <button
                  type="button"
                  className="text-button add-note-link"
                  onClick={() => setWritingNote(true)}
                >
                  + Add a note
                </button>
              ))}
          </div>
          <div className="add-item-side">
            <div
              className="cover-preview"
              data-testid="cover-drop"
              title="Drop a picture here"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault()
                const file = Array.from(event.dataTransfer.files).find((dropped) =>
                  dropped.type.startsWith('image/'),
                )
                if (file) void takeCoverPicture(file)
              }}
            >
              {previewUrl && !previewFailed ? (
                <img
                  className={isArtist ? 'cover cover-artist' : 'cover'}
                  src={previewUrl}
                  alt="Preview"
                  onError={() => setPreviewFailed(true)}
                />
              ) : (
                <div className={isArtist ? 'cover cover-artist cover-placeholder' : 'cover cover-placeholder'}>
                  {previewFailed ? "That image couldn't load" : 'Preview'}
                </div>
              )}
            </div>
            {summary !== undefined ? (
              <p className="add-item-summary">
                {summary.text} <span className="summary-source">({summary.source})</span>
              </p>
            ) : (
              summaryLookedUp && <p className="add-item-summary">No summary found.</p>
            )}
          </div>
        </div>
        <div className="dialog-actions">
          <button type="button" className="secondary-button" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="primary-button">
            Add to shelf
          </button>
        </div>
      </form>
    </div>
  )
}
