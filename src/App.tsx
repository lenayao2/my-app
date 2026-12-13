import { useEffect, useRef, useState } from 'react'
import './App.css'
import './designs.css'
import { AddItemDialog, type AddItemMode } from './components/AddItemDialog'
import { ArtistPage } from './components/ArtistPage'
import { EditableName } from './components/EditableName'
import { FavouritesPage } from './components/FavouritesPage'
import { ItemDetailDialog } from './components/ItemDetailDialog'
import { LibrarySidebar } from './components/LibrarySidebar'
import type { ShelfHolds } from './components/AddShelfForm'
import { MoreMenu } from './components/MoreMenu'
import { ReferenceImageDialog } from './components/ReferenceImageDialog'
import { ReferencesPage } from './components/ReferencesPage'
import { SearchDialog } from './components/SearchDialog'
import { SeriesDialog } from './components/SeriesDialog'
import { exportImages, importImages, removeUnusedImages, saveImageFiles } from './imageStore'
import { forgetImageUrls } from './useImageUrl'
import { isTyping } from './isTyping'
import { searchLibrary, type SearchResult } from './search'
import { lookUpSummary } from './summaries'
import { searchSourceFor } from './titleSearch'
import {
  changeGroupKey,
  describeChange,
  loadHistory,
  recordEntry,
  saveHistory,
} from './history'
import { HistoryDialog } from './components/HistoryDialog'
import { FindSeriesDialog } from './components/FindSeriesDialog'
import type { ColourFamily } from './colours'
import { ShelfRow } from './components/ShelfRow'
import { WalkInHall } from './hall/WalkInHall'
import {
  ROOT_FOLDER_ID,
  createArtistProfile,
  findItem,
  findSameTitle,
  findSeries,
  findShelf,
  findShelfOfItem,
  folderLabel,
  libraryReducer,
  linkChoices,
  otherMediaShelves,
  seriesAcrossShelves,
  seriesChoices,
  seriesOf,
  shelfKind,
  shelfStatusLabels,
  usedImageIds,
  type Library,
  type LibraryAction,
  type LibraryItem,
  type ReferenceFolder,
  type Section,
  type Shelf,
  type ShelfKind,
  type StatusLabels,
} from './library'
import { parseDesign, type DesignChoice } from './designs'
import {
  backupFileName,
  countItems,
  createBackupFile,
  readBackupFile,
  saveBackupFile,
} from './backup'
import { loadLibrary, saveLibrary } from './storage'

interface Notice {
  message: string
  /** The history entry of the change it's about; Undo shows while that's still the newest change. */
  entryId?: string
}

/** The newest change, which can be undone: its history entry and the library from before it. */
interface UndoableChange {
  entryId: string
  before: Library
}

interface Viewing {
  itemId: string
  statusLabels: StatusLabels
}

interface ViewingSeries {
  seriesId: string
  statusLabels: StatusLabels
}

/**
 * The time now. Kept out of the component because the linter can't tell
 * that it's only read when something is clicked, never while drawing.
 */
const currentTime = () => Date.now()

/** Which add form each kind of shelf uses (References adds images instead). */
const ADD_MODES: Record<Exclude<ShelfKind, 'references'>, AddItemMode> = {
  media: 'media',
  artists: 'artist',
  links: 'simple',
}

/** The Favourites tab isn't a stored section, so it gets its own id. */
/** How long a card found by search glows. */
const FOUND_GLOW_MS = 2500
const FAVOURITES_TAB = 'favourites'

const DESIGN_KEY = 'art-library-design-preview'

function loadDesign(): DesignChoice {
  try {
    return parseDesign(localStorage.getItem(DESIGN_KEY))
  } catch {
    return parseDesign(null)
  }
}

interface AddingTo {
  shelf: Shelf
  mode: AddItemMode
  statusLabels: StatusLabels
}

export default function App() {
  const [initial] = useState(loadLibrary)
  const [library, setLibrary] = useState<Library>(initial.library)
  const [design, setDesign] = useState(loadDesign)
  /** The shelf picked in the sidebar; the section's first shelf if none. */
  const [pickedShelfId, setPickedShelfId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState(initial.error)
  const [saveFailed, setSaveFailed] = useState(false)
  const [selectedSectionId, setSelectedSectionId] = useState<string | undefined>(
    library.sections[0]?.id,
  )
  const [openArtistId, setOpenArtistId] = useState<string | null>(null)
  const [addingTo, setAddingTo] = useState<AddingTo | null>(null)
  const [viewing, setViewing] = useState<Viewing | null>(null)
  /** The series whose pop-up is open; an entry opened from it stacks on top. */
  const [viewingSeries, setViewingSeries] = useState<ViewingSeries | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  /** The notice the mouse is over, which stays up; a new notice isn't held. */
  const [heldNotice, setHeldNotice] = useState<Notice | null>(null)
  const holdingNotice = notice !== null && heldNotice === notice
  const [history, setHistory] = useState(loadHistory)
  const [showingHistory, setShowingHistory] = useState(false)
  /** The shelf Find series is checking, by id. */
  const [findingSeriesOn, setFindingSeriesOn] = useState<string | null>(null)
  /** The item search just took Lena to, glowing for a moment. */
  const [justFound, setJustFound] = useState<{ itemId: string; at: number } | null>(null)
  useEffect(() => {
    if (justFound === null) return
    const timer = setTimeout(() => setJustFound(null), FOUND_GLOW_MS)
    return () => clearTimeout(timer)
  }, [justFound])
  const findingSeriesShelf = findingSeriesOn === null ? undefined : findShelf(library, findingSeriesOn)
  /** Not kept after a refresh: that would need a second copy of the library in storage. */
  const [undoable, setUndoable] = useState<UndoableChange | null>(null)
  /** The References folder being looked at, and the image open large. */
  const [referenceFolderId, setReferenceFolderId] = useState(ROOT_FOLDER_ID)
  const [viewingImageId, setViewingImageId] = useState<string | null>(null)
  /** Tags being found across all folders; none means a folder is shown. */
  const [referenceTags, setReferenceTags] = useState<string[]>([])
  /** Showing every reference image at once, rather than one folder. */
  const [showingAllImages, setShowingAllImages] = useState(false)
  /** A colour being found across all reference images. */
  const [referenceColour, setReferenceColour] = useState<ColourFamily | null>(null)
  const [searching, setSearching] = useState(false)
  /** Walking around the 3D library instead of the normal view. */
  const [walkingIn, setWalkingIn] = useState(false)
  /** The newest library, for changes that finish after a wait (like saving images). */
  const latestLibrary = useRef(library)
  const latestHistory = useRef(history)
  const latestUndoable = useRef(undoable)

  useEffect(() => {
    document.documentElement.dataset.skin = 'grimoire'
    document.documentElement.dataset.background = design.background
    try {
      localStorage.setItem(DESIGN_KEY, JSON.stringify(design))
    } catch {
      // The design just won't be remembered after a refresh.
    }
  }, [design])


  // "/" opens the search from anywhere, unless it's being typed into a box.
  useEffect(() => {
    const openSearch = (event: KeyboardEvent) => {
      if (event.key !== '/' || isTyping(event.target)) return
      event.preventDefault()
      setSearching(true)
    }
    document.addEventListener('keydown', openSearch)
    return () => document.removeEventListener('keydown', openSearch)
  }, [])

  // Clears out image files left behind by deleted references (kept until now for Undo).
  useEffect(() => {
    if (initial.error !== undefined) return
    removeUnusedImages(usedImageIds(initial.library)).catch(() => {
      // Leftover files only take space; they can be cleaned next time.
    })
  }, [initial])

  useEffect(() => {
    if (notice === null || holdingNotice) return
    const timer = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(timer)
  }, [notice, holdingNotice])

  /** Shows a new version of the library and saves it. */
  const commit = (next: Library) => {
    latestLibrary.current = next
    setLibrary(next)
    setSaveFailed(!saveLibrary(next))
  }

  /**
   * Adds a change to the history and makes it the one Undo goes back from.
   * Typing in one box is one change, so Undo goes back to before the typing.
   */
  const record = (before: Library, text: string, groupKey?: string): string => {
    const { entries, entry } = recordEntry(latestHistory.current, text, currentTime(), groupKey)
    latestHistory.current = entries
    setHistory(entries)
    saveHistory(entries)
    const previous = latestUndoable.current
    const change = {
      entryId: entry.id,
      before: previous?.entryId === entry.id ? previous.before : before,
    }
    latestUndoable.current = change
    setUndoable(change)
    return entry.id
  }

  /**
   * Makes a change to the newest library, so changes that arrive together
   * (like several images finishing loading at once) all keep each other.
   */
  const apply = (action: LibraryAction, message?: string): Library => {
    const current = latestLibrary.current
    const next = libraryReducer(current, action)
    const text = next === current ? null : describeChange(current, action)
    const entryId = text === null ? undefined : record(current, text, changeGroupKey(action))
    if (message !== undefined) setNotice({ message, entryId })
    commit(next)
    return next
  }

  /** Puts the library back to just before the newest change, and marks it undone. */
  const undoLatest = () => {
    const change = latestUndoable.current
    if (change === null) return
    commit(change.before)
    const entries = latestHistory.current.map((entry) =>
      entry.id === change.entryId ? { ...entry, undone: true } : entry,
    )
    latestHistory.current = entries
    setHistory(entries)
    saveHistory(entries)
    latestUndoable.current = null
    setUndoable(null)
    setNotice({ message: 'Undone.' })
  }

  const showingFavourites = selectedSectionId === FAVOURITES_TAB
  const section = showingFavourites
    ? undefined
    : (library.sections.find((candidate) => candidate.id === selectedSectionId) ??
      library.sections[0])
  const openArtist = openArtistId === null ? undefined : findItem(library, openArtistId)
  const viewedItem = viewing === null ? undefined : findItem(library, viewing.itemId)
  const viewedItemShelf = viewedItem && findShelfOfItem(library, viewedItem.id)
  /** The database the viewed item's shelf searches, to look up what an item is about. */
  const viewedItemSource = viewedItemShelf && searchSourceFor(viewedItemShelf)
  // Taking the second-last entry out ends a series, which closes its pop-up.
  const viewedSeries = viewingSeries === null ? undefined : findSeries(library, viewingSeries.seriesId)

  const deleteSection = () => {
    if (section === undefined) return
    const itemCount = section.shelves.reduce((total, shelf) => total + shelf.items.length, 0)
    if (
      itemCount > 0 &&
      !window.confirm(`Delete “${section.name}” and the ${itemCount} items on its shelves?`)
    ) {
      return
    }
    apply({ kind: 'deleteSection', sectionId: section.id }, `Deleted “${section.name}”.`)
    setSelectedSectionId(library.sections.find((other) => other.id !== section.id)?.id)
  }

  /** The References folder on screen; the top level if it was deleted. */
  const currentFolderId = library.references.folders.some(
    (folder) => folder.id === referenceFolderId,
  )
    ? referenceFolderId
    : ROOT_FOLDER_ID
  const viewedImage = library.references.images.find((image) => image.id === viewingImageId)

  /** Shows one References folder, leaving All images or a tag or colour search. */
  const openReferenceFolder = (folderId: string) => {
    setReferenceTags([])
    setReferenceColour(null)
    setShowingAllImages(false)
    setReferenceFolderId(folderId)
  }

  /** Finds reference images in a colour (or stops, with null). */
  const findReferenceColour = (colour: ColourFamily | null) => {
    setReferenceTags([])
    setReferenceColour(colour)
  }

  /** True when a References folder is on screen, not a search or All images. */
  const inReferenceFolder =
    referenceTags.length === 0 && referenceColour === null && !showingAllImages

  /** Opens a reference image large, remembering when, for "Recently opened". */
  const openReferenceImage = (imageId: string) => {
    setViewingImageId(imageId)
    apply({ kind: 'updateReferenceImage', imageId, changes: { openedAt: currentTime() } })
  }

  /** Stores one uploaded cover picture, returning its id (or undefined, with a notice, if not). */
  const saveCoverImage = async (file: File): Promise<string | undefined> => {
    const { added, skipped, failed } = await saveImageFiles([file])
    if (skipped > 0) setNotice({ message: 'Only images (PNG, JPG, GIF, WebP) can be covers.' })
    else if (failed) setNotice({ message: "That picture couldn't be saved. Storage may be full." })
    return added[0]?.id
  }

  /** Stores a picture and makes it an item's (or artist's) cover, replacing any link. */
  const uploadCover = async (itemId: string, file: File) => {
    const coverImageId = await saveCoverImage(file)
    if (coverImageId === undefined) return
    apply({ kind: 'editItemDetails', itemId, changes: { coverImageId, coverUrl: '' } })
  }

  /** Saves dropped, pasted, or picked images into the open folder, skipping other files. */
  const addReferenceFiles = async (files: File[]) => {
    const folderId = currentFolderId
    const { added, skipped, failed } = await saveImageFiles(files)
    if (added.length > 0) {
      apply({ kind: 'addReferenceImages', folderId, images: added })
    }
    if (failed) {
      setNotice({ message: "Some images couldn't be saved. The browser's storage may be full." })
    } else if (skipped > 0) {
      setNotice({
        message: `Only images (PNG, JPG, GIF, WebP) can be added, so ${skipped} ${
          skipped === 1 ? 'file was' : 'files were'
        } skipped.`,
      })
    }
  }

  const deleteReferenceFolder = (folder: ReferenceFolder) =>
    apply(
      { kind: 'deleteReferenceFolder', folderId: folder.id },
      `Deleted folder “${folder.name}”.`,
    )

  /** "1 image" or "3 images", for notices. */
  const imageCount = (imageIds: string[]) =>
    imageIds.length === 1 ? '1 image' : `${imageIds.length} images`

  const deleteReferenceImages = (imageIds: string[]) => {
    setViewingImageId(null)
    apply({ kind: 'deleteReferenceImages', imageIds }, `Deleted ${imageCount(imageIds)}.`)
  }

  const removeReferenceImages = (imageIds: string[]) => {
    setViewingImageId(null)
    apply(
      { kind: 'removeImagesFromFolder', imageIds, folderId: currentFolderId },
      `Removed ${imageCount(imageIds)} from this folder.`,
    )
  }

  const moveReferenceImages = (imageIds: string[], toFolderId: string) =>
    apply(
      { kind: 'moveReferenceImages', imageIds, fromFolderId: currentFolderId, toFolderId },
      `Moved ${imageCount(imageIds)} to ${folderLabel(library.references, toFolderId)}.`,
    )

  const addReferenceImagesToFolder = (imageIds: string[], folderId: string) =>
    apply(
      { kind: 'addImagesToFolder', imageIds, folderId },
      `Added ${imageCount(imageIds)} to ${folderLabel(library.references, folderId)} too.`,
    )

  /** Goes to what was picked in the search: its shelf, artist page, or References folder. */
  /**
   * Goes to what search found. An item on a shelf is shown in place, glowing,
   * unless `open` asks for its pop-up (as "Open it" on a duplicate does).
   */
  const openSearchResult = (result: SearchResult, open = false) => {
    setSearching(false)
    setReferenceTags([])
    setReferenceColour(null)
    setShowingAllImages(false)
    if (result.kind === 'reference') {
      const home = library.sections.flatMap((candidate) =>
        candidate.shelves
          .filter((shelf) => shelfKind(shelf, candidate) === 'references')
          .map((shelf) => ({ section: candidate, shelf })),
      )[0]
      if (home !== undefined) pickShelf(home.section, home.shelf.id)
      setReferenceFolderId(result.image.folderIds[0])
      openReferenceImage(result.image.id)
      return
    }
    if (result.kind === 'artistItem') {
      const artistShelf = findShelfOfItem(library, result.artist.id)
      if (artistShelf) pickShelf(result.section, artistShelf.id)
      setOpenArtistId(result.artist.id)
      setViewing({ itemId: result.item.id, statusLabels: result.section.statusLabels })
      return
    }
    pickShelf(result.section, result.shelf.id)
    const { filter = 'all' } = result.shelf
    // A shelf showing only one status could hide what was found, so it shows everything.
    if (result.kind === 'item' && filter !== 'all' && result.item.status !== filter) {
      apply({ kind: 'setShelfFilter', shelfId: result.shelf.id, filter: 'all' })
    }
    // An artist opens their own page, as before; other items are shown in place.
    if (open || result.item.profile) openItem(result.item, shelfStatusLabels(result.shelf, result.section))
    else setJustFound({ itemId: result.item.id, at: currentTime() })
  }

  /** Goes to an item already in the library (on its shelf or artist page) and opens it. */
  const openExistingItem = (item: LibraryItem) => {
    const result = searchLibrary(library, item.title).find(
      (found) => 'item' in found && found.item.id === item.id,
    )
    if (result) openSearchResult(result, true)
  }

  const toggleFavourite = (item: LibraryItem) =>
    apply(
      { kind: 'toggleFavourite', itemId: item.id },
      item.favourite
        ? `Removed “${item.title}” from favourites.`
        : `Added “${item.title}” to favourites.`,
    )

  const openItem = (item: LibraryItem, statusLabels: StatusLabels) => {
    if (item.profile) {
      setOpenArtistId(item.id)
    } else {
      setViewing({ itemId: item.id, statusLabels })
    }
  }

  /** Opens an item picked in the walk-in library, with its own shelf's wording. */
  const openItemById = (itemId: string) => {
    const item = findItem(library, itemId)
    const shelf = findShelfOfItem(library, itemId)
    const itemSection = library.sections.find((candidate) =>
      candidate.shelves.some((each) => each.id === shelf?.id),
    )
    if (item === undefined || shelf === undefined || itemSection === undefined) return
    if (item.profile) setWalkingIn(false)
    openItem(item, shelfStatusLabels(shelf, itemSection))
  }

  const renderShelf = (
    shelf: Shelf,
    mode: AddItemMode,
    statusLabels: StatusLabels,
    headingLevel: 'h3' | 'h4',
  ) => (
    <ShelfRow
      key={shelf.id}
      shelf={shelf}
      statusLabels={statusLabels}
      headingLevel={headingLevel}
      onRename={(name) => apply({ kind: 'renameShelf', shelfId: shelf.id, name })}
      onDelete={() => {
        if (
          shelf.items.length > 0 &&
          !window.confirm(`Delete the shelf “${shelf.name}” and its ${shelf.items.length} items?`)
        ) {
          return
        }
        apply({ kind: 'deleteShelf', shelfId: shelf.id }, `Deleted shelf “${shelf.name}”.`)
      }}
      onAddItem={() => setAddingTo({ shelf, mode, statusLabels })}
      onOpenItem={(itemId) => {
        const item = shelf.items.find((candidate) => candidate.id === itemId)
        if (item) openItem(item, statusLabels)
      }}
      onOpenSeries={(seriesId) => setViewingSeries({ seriesId, statusLabels })}
      onFindSeries={() => setFindingSeriesOn(shelf.id)}
      justFound={justFound ?? undefined}
      holdsArtists={mode === 'artist'}
      onDeleteItem={(itemId) => {
        const title = shelf.items.find((item) => item.id === itemId)?.title
        apply({ kind: 'deleteItem', itemId }, `Deleted “${title}”.`)
      }}
      onToggleFavouriteItem={(itemId) => {
        const item = shelf.items.find((candidate) => candidate.id === itemId)
        if (item) toggleFavourite(item)
      }}
      onSortChange={(sort) => apply({ kind: 'setShelfSort', shelfId: shelf.id, sort })}
      onMoveItem={(itemId, targetId, position) =>
        apply({ kind: 'moveItem', itemId, targetId, position })
      }
      onGroupItem={(itemId, targetId) => {
        const title = shelf.items.find((item) => item.id === itemId)?.title
        const into = shelf.series?.find((series) => series.entryIds.includes(targetId))?.title
        const named = into ?? shelf.items.find((item) => item.id === targetId)?.title
        apply({ kind: 'addToSeries', itemId, targetId }, `Added “${title}” to the “${named}” series.`)
      }}
      onFilterChange={
        mode === 'media'
          ? (filter) => apply({ kind: 'setShelfFilter', shelfId: shelf.id, filter })
          : undefined
      }
      onAddType={
        mode === 'media'
          ? (type) => apply({ kind: 'addShelfType', shelfId: shelf.id, type })
          : undefined
      }
      onRemoveType={
        mode === 'media'
          ? (type) => apply({ kind: 'removeShelfType', shelfId: shelf.id, type })
          : undefined
      }
    />
  )

  const renderSection = () => {
    if (section === undefined) {
      return (
        <div className="empty-library">
          <h2>Your library is empty</h2>
          <p>Start by adding a section above, like “Watch” or “Art”.</p>
        </div>
      )
    }
    return (
      <>
        <div className="section-header">
          <div className="header-title">
            <EditableName
              name={section.name}
              label="section"
              headingLevel="h2"
              onRename={(name) => apply({ kind: 'renameSection', sectionId: section.id, name })}
            />
            <MoreMenu
              name={section.name}
              items={[{ label: 'Delete section', onSelect: deleteSection, danger: true }]}
            />
          </div>
        </div>
        {section.shelves.length === 0 && (
          <p className="empty-section">
            No shelves yet. Add one with + New shelf in the sidebar.
          </p>
        )}
        {pickedShelves(section).map((shelf) => {
          const kind = shelfKind(shelf, section)
          return kind === 'references' ? (
            <ReferencesPage
              key={shelf.id}
              references={library.references}
              folderId={currentFolderId}
              tags={referenceTags}
              onChangeTags={(tags) => {
                setReferenceColour(null)
                setReferenceTags(tags)
              }}
              colour={referenceColour}
              onChangeColour={findReferenceColour}
              showingAll={showingAllImages}
              onShowAll={() => {
                setReferenceColour(null)
                setShowingAllImages(true)
              }}
              onOpenFolder={openReferenceFolder}
              onAddFolder={(name) =>
                apply({ kind: 'addReferenceFolder', parentId: currentFolderId, name })
              }
              onRenameFolder={(folderId, name) =>
                apply({ kind: 'renameReferenceFolder', folderId, name })
              }
              onDeleteFolder={deleteReferenceFolder}
              onAddFiles={(files) => void addReferenceFiles(files)}
              onOpenImage={(image) => openReferenceImage(image.id)}
              onMoveImages={moveReferenceImages}
              onAddImagesToFolder={addReferenceImagesToFolder}
              onRemoveImages={removeReferenceImages}
              onDeleteImages={deleteReferenceImages}
              onMeasureImage={(imageId, changes) =>
                apply({ kind: 'updateReferenceImage', imageId, changes })
              }
            />
          ) : (
            renderShelf(shelf, ADD_MODES[kind], shelfStatusLabels(shelf, section), 'h3')
          )
        })}
      </>
    )
  }

  /** Only the shelf picked in the sidebar is shown. */
  const pickedShelves = (current: Section) => {
    const picked =
      current.shelves.find((shelf) => shelf.id === pickedShelfId) ?? current.shelves[0]
    return picked ? [picked] : []
  }
  const currentShelfId =
    showingFavourites || section === undefined ? undefined : pickedShelves(section)[0]?.id

  const pickShelf = (pickedSection: Section, shelfId: string) => {
    setSelectedSectionId(pickedSection.id)
    setPickedShelfId(shelfId)
    setOpenArtistId(null)
  }

  const backUp = async () => {
    const imageIds = [...usedImageIds(library)]
    if (imageIds.length > 0) setNotice({ message: 'Backing up…' })
    const images = await exportImages(imageIds)
    const saved = await saveBackupFile(
      createBackupFile(library, images),
      backupFileName(new Date()),
    )
    setNotice(saved ? { message: 'Backup saved.' } : null)
  }

  const restore = async (file: File) => {
    const result = readBackupFile(await file.text())
    if ('error' in result) {
      setNotice({ message: result.error })
      return
    }
    const current = countItems(library)
    const restored = countItems(result.library)
    const imageIds = Object.keys(result.images)
    const andImages =
      imageIds.length === 0
        ? ''
        : ` and ${imageIds.length} reference ${imageIds.length === 1 ? 'image' : 'images'}`
    if (
      !window.confirm(
        `Replace your current library (${current} items) with this backup ` +
          `(${restored} items${andImages})?`,
      )
    ) {
      return
    }
    try {
      await importImages(result.images)
    } catch {
      setNotice({
        message: "The backup's reference images couldn't be restored, so nothing was changed.",
      })
      return
    }
    forgetImageUrls(imageIds)
    const entryId = record(latestLibrary.current, `Restored a backup (${restored} items)`)
    setNotice({ message: `Restored ${restored} items from the backup.`, entryId })
    commit(result.library)
    setSelectedSectionId(result.library.sections[0]?.id)
    setPickedShelfId(null)
    setOpenArtistId(null)
  }

  /** Adds a shelf to a section and opens it, so it's ready to fill. */
  const addShelf = (shelfSection: Section, name: string, holds?: ShelfHolds) => {
    const before = new Set(shelfSection.shelves.map((shelf) => shelf.id))
    const next = apply({ kind: 'addShelf', sectionId: shelfSection.id, name, holds })
    const added = next.sections
      .find((candidate) => candidate.id === shelfSection.id)
      ?.shelves.find((shelf) => !before.has(shelf.id))
    setSelectedSectionId(shelfSection.id)
    if (added) setPickedShelfId(added.id)
    setOpenArtistId(null)
  }

  const addSection = (name: string) => {
    const before = new Set(library.sections.map((existing) => existing.id))
    const next = apply({ kind: 'addSection', name })
    setSelectedSectionId(next.sections.find((added) => !before.has(added.id))?.id)
    setOpenArtistId(null)
  }

  const renderArtist = () => {
    if (openArtist?.profile === undefined) return null
    const artist = { ...openArtist, profile: openArtist.profile }
    return (
      <ArtistPage
        artist={artist}
        backLabel={`Back to ${showingFavourites ? 'Favourites' : (section?.name ?? 'library')}`}
        onBack={() => setOpenArtistId(null)}
        onRename={(title) => apply({ kind: 'renameItem', itemId: artist.id, title })}
        onDelete={() => {
          apply({ kind: 'deleteItem', itemId: artist.id }, `Deleted “${artist.title}”.`)
          setOpenArtistId(null)
        }}
        onToggleFavourite={() => toggleFavourite(artist)}
        onAddLink={(url, label) => apply({ kind: 'addProfileLink', itemId: artist.id, url, label })}
        onDeleteLink={(linkId) =>
          apply({ kind: 'deleteProfileLink', itemId: artist.id, linkId }, 'Deleted link.')
        }
        onAddShelf={(name) => apply({ kind: 'addProfileShelf', itemId: artist.id, name })}
        onEditPicture={(changes) => apply({ kind: 'editItemDetails', itemId: artist.id, changes })}
        onUploadPicture={(file) => void uploadCover(artist.id, file)}
      >
        {artist.profile.shelves.map((shelf) =>
          renderShelf(shelf, 'simple', section?.statusLabels ?? { done: '', planned: '' }, 'h4'),
        )}
      </ArtistPage>
    )
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>My Library</h1>
        <button type="button" className="secondary-button walk-in-button" onClick={() => setWalkingIn(true)}>
          Walk in
        </button>
      </header>

      {loadError && (
        <p className="banner banner-error" role="alert">
          {loadError}{' '}
          <button type="button" className="text-button" onClick={() => setLoadError(undefined)}>
            Dismiss
          </button>
        </p>
      )}
      {saveFailed && (
        <p className="banner banner-error" role="alert">
          Your latest change couldn't be saved. It will be lost if you refresh the page.
        </p>
      )}

      <main className="with-sidebar">
        <div className="main-content">
          {openArtist?.profile !== undefined ? (
            renderArtist()
          ) : showingFavourites ? (
            <FavouritesPage
              library={library}
              onOpenItem={openItem}
              onToggleFavourite={toggleFavourite}
            />
          ) : (
            renderSection()
          )}
        </div>
        <LibrarySidebar
          library={library}
          showingFavourites={showingFavourites}
          currentSectionId={section?.id}
          currentShelfId={currentShelfId}
          onPickSection={(pickedSection) => {
            setSelectedSectionId(pickedSection.id)
            setPickedShelfId(null)
            setOpenArtistId(null)
          }}
          onPickFavourites={() => {
            setSelectedSectionId(FAVOURITES_TAB)
            setOpenArtistId(null)
          }}
          onPickShelf={pickShelf}
          onSearch={() => setSearching(true)}
          onAddSection={addSection}
          onAddShelf={addShelf}
          background={design.background}
          onChangeBackground={(background) => setDesign({ ...design, background })}
          onBackUp={backUp}
          onRestore={restore}
          onOpenHistory={() => setShowingHistory(true)}
        />
      </main>

      {walkingIn && (
        <WalkInHall
          library={library}
          paused={viewing !== null || searching}
          onOpenItem={openItemById}
          onLeave={() => setWalkingIn(false)}
        />
      )}

      {viewingSeries !== null && viewedSeries !== undefined && (
        <SeriesDialog
          series={viewedSeries.series}
          entries={viewedSeries.entries}
          coverId={viewedSeries.series.coverItemId ?? viewedSeries.series.entryIds[0]}
          statusLabels={viewingSeries.statusLabels}
          onClose={() => setViewingSeries(null)}
          onRename={(title) =>
            apply({ kind: 'renameSeries', seriesId: viewedSeries.series.id, title })
          }
          onOpenEntry={(item) => openItem(item, viewingSeries.statusLabels)}
          onMoveEntry={(itemId, direction) =>
            apply({ kind: 'moveSeriesEntry', seriesId: viewedSeries.series.id, itemId, direction })
          }
          onSetCover={(itemId) =>
            apply({ kind: 'setSeriesCover', seriesId: viewedSeries.series.id, itemId })
          }
          onTakeOut={(itemId) => apply({ kind: 'removeFromSeries', itemId })}
          shelfName={viewedSeries.shelf.name}
          elsewhere={seriesAcrossShelves(library, viewedSeries.series.id)
            .slice(1)
            .map((part) => ({
              shelfName: part.shelf.name,
              entries: part.entries,
              statusLabels: shelfStatusLabels(part.shelf, part.section),
            }))}
          onOpenElsewhere={(item, labels) => openItem(item, labels)}
        />
      )}

      {viewing !== null && viewedItem !== undefined && (
        <ItemDetailDialog
          item={viewedItem}
          statusLabels={viewing.statusLabels}
          types={viewedItemShelf?.types ?? []}
          multipleTypes={viewedItemShelf?.multipleTypes === true}
          seriesName={viewedItemShelf && seriesOf(viewedItemShelf, viewedItem.id)?.title}
          seriesChoices={
            viewedItemShelf
              ? seriesChoices(viewedItemShelf, viewedItem.id)
              : { series: [], items: [] }
          }
          onAddToSeries={(targetId) =>
            apply({ kind: 'addToSeries', itemId: viewedItem.id, targetId })
          }
          linkChoices={viewedItem.profile ? [] : linkChoices(library, viewedItem.id)}
          onLinkAcrossShelves={(targetId) =>
            apply({ kind: 'linkAcrossShelves', itemId: viewedItem.id, targetId })
          }
          onLeaveSeries={() => apply({ kind: 'removeFromSeries', itemId: viewedItem.id })}
          onLookUpSummary={
            viewedItemSource && (() => lookUpSummary(viewedItemSource, viewedItem.title))
          }
          onSaveSummary={(summary) =>
            apply({ kind: 'setItemSummary', itemId: viewedItem.id, summary })
          }
          onClose={() => setViewing(null)}
          onSetStatus={(status) => apply({ kind: 'setItemStatus', itemId: viewedItem.id, status })}
          onSetRating={(rating) =>
            apply({ kind: 'setItemRating', itemId: viewedItem.id, rating })
          }
          onToggleFavourite={() => toggleFavourite(viewedItem)}
          onRename={(title) => apply({ kind: 'renameItem', itemId: viewedItem.id, title })}
          onEditDetails={(changes) =>
            apply({ kind: 'editItemDetails', itemId: viewedItem.id, changes })
          }
          onUploadCover={(file) => void uploadCover(viewedItem.id, file)}
          onSetNote={(note) =>
            apply({ kind: 'setItemNote', itemId: viewedItem.id, note, editedAt: Date.now() })
          }
        />
      )}

      {findingSeriesShelf && (
        <FindSeriesDialog
          shelf={findingSeriesShelf}
          otherShelves={otherMediaShelves(library, findingSeriesShelf.id)}
          onGroup={(groups, links) => {
            for (const group of groups) {
              for (const itemId of group.itemIds) {
                apply({ kind: 'addToSeries', itemId, targetId: group.targetId })
              }
            }
            // After grouping, so a linked item brings its new series along.
            for (const link of links) {
              apply({ kind: 'linkAcrossShelves', itemId: link.fromItemId, targetId: link.targetId })
            }
            setNotice({ message: `Grouped ${groups.length + links.length} series.` })
            setFindingSeriesOn(null)
          }}
          onRemember={(ids) => apply({ kind: 'rememberAniListIds', ids })}
          onClose={() => setFindingSeriesOn(null)}
        />
      )}

      {showingHistory && (
        <HistoryDialog
          entries={history}
          undoableId={undoable?.entryId}
          onUndo={undoLatest}
          onClose={() => setShowingHistory(false)}
        />
      )}

      {searching && (
        <SearchDialog
          library={library}
          onPick={(result) => openSearchResult(result)}
          onClose={() => setSearching(false)}
        />
      )}

      {viewedImage !== undefined && (
        <ReferenceImageDialog
          image={viewedImage}
          references={library.references}
          onClose={() => setViewingImageId(null)}
          onAddToFolder={(folderId) => addReferenceImagesToFolder([viewedImage.id], folderId)}
          onRemoveFromFolder={() => removeReferenceImages([viewedImage.id])}
          onDelete={() => deleteReferenceImages([viewedImage.id])}
          onSetSource={(sourceUrl) =>
            apply({ kind: 'updateReferenceImage', imageId: viewedImage.id, changes: { sourceUrl } })
          }
          onSetNote={(note) =>
            apply({ kind: 'updateReferenceImage', imageId: viewedImage.id, changes: { note } })
          }
          onAddTag={(tag) => apply({ kind: 'addReferenceTag', imageId: viewedImage.id, tag })}
          onRemoveTag={(tag) => apply({ kind: 'removeReferenceTag', imageId: viewedImage.id, tag })}
          onRename={(name) =>
            apply({ kind: 'renameReferenceImage', imageId: viewedImage.id, name })
          }
          inFolder={inReferenceFolder}
          onShowTag={(tag) => {
            setViewingImageId(null)
            setReferenceColour(null)
            setReferenceTags([tag])
          }}
          onShowColour={(colour) => {
            setViewingImageId(null)
            findReferenceColour(colour)
          }}
          onShowFolder={(folderId) => {
            setViewingImageId(null)
            openReferenceFolder(folderId)
          }}
        />
      )}

      {addingTo !== null && (
        <AddItemDialog
          shelf={addingTo.shelf}
          mode={addingTo.mode}
          statusLabels={addingTo.statusLabels}
          onCancel={() => setAddingTo(null)}
          onSaveImage={saveCoverImage}
          findSameTitle={(title) => findSameTitle(library, title)}
          onOpenExisting={(item) => {
            setAddingTo(null)
            openExistingItem(item)
          }}
          otherShelves={otherMediaShelves(library, addingTo.shelf.id)}
          onAdd={(item, seriesTargetId, linkTargetId) => {
            const withProfile =
              addingTo.mode === 'artist' ? { ...item, profile: createArtistProfile() } : item
            apply(
              { kind: 'addItem', shelfId: addingTo.shelf.id, item: withProfile, seriesTargetId, linkTargetId },
              seriesTargetId === undefined && linkTargetId === undefined
                ? `Added “${item.title.trim()}” to ${addingTo.shelf.name}.`
                : `Added “${item.title.trim()}” to its series on ${addingTo.shelf.name}.`,
            )
            setAddingTo(null)
          }}
        />
      )}

      <div className="notice-area" aria-live="polite">
        {notice !== null && (
          <div
            className="notice"
            onMouseEnter={() => setHeldNotice(notice)}
            onMouseLeave={() => setHeldNotice(null)}
          >
            {notice.message}
            {notice.entryId !== undefined && notice.entryId === undoable?.entryId && (
              <button type="button" className="text-button" onClick={undoLatest}>
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
