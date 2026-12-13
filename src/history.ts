import {
  SORT_NAMES,
  createId,
  findItem,
  findSeries,
  folderLabel,
  seriesOf,
  shelfStatusLabels,
  type Library,
  type LibraryAction,
  type Section,
  type Shelf,
} from './library'

/*
 * A record of every change made to the library, newest first, in plain
 * words ("Deleted “Arcane” from “Animation”"), kept for 30 days. It is only
 * a record: the app offers Undo for the newest change alone.
 */

export interface HistoryEntry {
  id: string
  /** When it happened, in milliseconds since 1970. */
  at: number
  text: string
  /** Set once the change has been undone. */
  undone?: boolean
  /** Changes with the same key in a row (typing in one notes box) count as one. */
  groupKey?: string
}

export const HISTORY_KEY = 'art-library-history'
const KEEP_FOR_MILLISECONDS = 30 * 24 * 60 * 60 * 1000
/** A ceiling, so a very busy month can't fill the browser's storage. */
const MOST_ENTRIES = 1000

/** Adds a change to the front of the history, forgetting anything older than 30 days. */
export function recordEntry(
  entries: HistoryEntry[],
  text: string,
  at: number,
  groupKey?: string,
): { entries: HistoryEntry[]; entry: HistoryEntry } {
  const latest = entries[0]
  const recent = entries.filter((entry) => at - entry.at <= KEEP_FOR_MILLISECONDS)
  if (groupKey !== undefined && latest?.groupKey === groupKey && !latest.undone) {
    const entry = { ...latest, at, text }
    return { entries: [entry, ...recent.slice(1)], entry }
  }
  const entry: HistoryEntry = { id: createId(), at, text, ...(groupKey !== undefined && { groupKey }) }
  return { entries: [entry, ...recent].slice(0, MOST_ENTRIES), entry }
}

export function loadHistory(): HistoryEntry[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]')
    return Array.isArray(saved) ? (saved as HistoryEntry[]) : []
  } catch {
    return []
  }
}

/** Saves the history; false if the browser's storage refused it. */
export function saveHistory(entries: HistoryEntry[]): boolean {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

/** Every shelf, including those on artists' pages, with the section it's under. */
function allShelves(library: Library): { shelf: Shelf; section: Section }[] {
  const found: { shelf: Shelf; section: Section }[] = []
  const visit = (shelves: Shelf[], section: Section) => {
    for (const shelf of shelves) {
      found.push({ shelf, section })
      for (const item of shelf.items) if (item.profile) visit(item.profile.shelves, section)
    }
  }
  for (const section of library.sections) visit(section.shelves, section)
  return found
}

const quoted = (name: string | undefined) => `“${(name ?? '').trim()}”`
const count = (amount: number, noun: string) => `${amount} ${noun}${amount === 1 ? '' : 's'}`

/**
 * A change in plain words, using names from the library as it was before
 * the change, or null for things that aren't changes to the library itself
 * (like which filter a shelf shows).
 */
export function describeChange(library: Library, action: LibraryAction): string | null {
  const shelves = allShelves(library)
  const shelfOf = (shelfId: string) => shelves.find(({ shelf }) => shelf.id === shelfId)
  const placeOf = (itemId: string) =>
    shelves.find(({ shelf }) => shelf.items.some((item) => item.id === itemId))
  const item = (itemId: string) => findItem(library, itemId)
  const title = (itemId: string) => quoted(item(itemId)?.title)
  const section = (sectionId: string) => library.sections.find((each) => each.id === sectionId)
  const itemCount = (list: Shelf[]) => list.reduce((total, shelf) => total + shelf.items.length, 0)
  const folder = (folderId: string) => quoted(folderLabel(library.references, folderId))
  const image = (imageId: string) =>
    quoted(library.references.images.find((each) => each.id === imageId)?.name)
  const images = (imageIds: string[]) =>
    imageIds.length === 1 ? image(imageIds[0]) : count(imageIds.length, 'image')
  const seriesName = (seriesId: string) => quoted(findSeries(library, seriesId)?.series.title)

  switch (action.kind) {
    case 'addSection':
      return `Added section ${quoted(action.name)}`
    case 'renameSection':
      return `Renamed section ${quoted(section(action.sectionId)?.name)} to ${quoted(action.name)}`
    case 'deleteSection': {
      const gone = section(action.sectionId)
      return `Deleted section ${quoted(gone?.name)} (${count(itemCount(gone?.shelves ?? []), 'item')})`
    }
    case 'addShelf':
      return `Added shelf ${quoted(action.name)} to ${quoted(section(action.sectionId)?.name)}`
    case 'addProfileShelf':
      return `Added shelf ${quoted(action.name)} to ${title(action.itemId)}'s page`
    case 'renameShelf':
      return `Renamed shelf ${quoted(shelfOf(action.shelfId)?.shelf.name)} to ${quoted(action.name)}`
    case 'deleteShelf': {
      const gone = shelfOf(action.shelfId)?.shelf
      return `Deleted shelf ${quoted(gone?.name)} (${count(gone?.items.length ?? 0, 'item')})`
    }
    case 'setShelfFilter':
      return null
    case 'setShelfSort':
      return `Sorted ${quoted(shelfOf(action.shelfId)?.shelf.name)} by ${SORT_NAMES[action.sort]}`
    case 'addShelfType':
      return `Added type ${quoted(action.type)} to ${quoted(shelfOf(action.shelfId)?.shelf.name)}`
    case 'removeShelfType':
      return `Removed type ${quoted(action.type)} from ${quoted(shelfOf(action.shelfId)?.shelf.name)}`
    case 'moveItem':
      return `Moved ${title(action.itemId)} ${action.position} ${title(action.targetId)}`
    case 'addItem': {
      const place = shelfOf(action.shelfId)
      const added = `Added ${quoted(action.item.title)} to ${quoted(place?.shelf.name)}`
      if (action.seriesTargetId === undefined || place === undefined) return added
      const series =
        place.shelf.series?.find((each) => each.id === action.seriesTargetId) ??
        seriesOf(place.shelf, action.seriesTargetId)
      return `${added}, in the ${quoted(series?.title ?? item(action.seriesTargetId)?.title)} series`
    }
    case 'renameItem':
      return `Renamed ${title(action.itemId)} to ${quoted(action.title)}`
    case 'editItemDetails': {
      const { coverUrl, coverImageId, link, type, types } = action.changes
      const what = [
        (coverUrl !== undefined || coverImageId !== undefined) && 'cover',
        link !== undefined && 'link',
        (type !== undefined || types !== undefined) && 'type',
      ].filter(Boolean)
      return `Changed the ${what.join(' and ') || 'details'} of ${title(action.itemId)}`
    }
    case 'deleteItem':
      return `Deleted ${title(action.itemId)} from ${quoted(placeOf(action.itemId)?.shelf.name)}`
    case 'setItemStatus': {
      const place = placeOf(action.itemId)
      const label = place ? shelfStatusLabels(place.shelf, place.section)[action.status] : action.status
      return `Marked ${title(action.itemId)} as ${label}`
    }
    case 'setItemRating':
      return action.rating === undefined
        ? `Cleared the rating of ${title(action.itemId)}`
        : `Rated ${title(action.itemId)} ${action.rating} ${action.rating === 1 ? 'star' : 'stars'}`
    case 'toggleFavourite':
      return item(action.itemId)?.favourite
        ? `Removed ${title(action.itemId)} from favourites`
        : `Added ${title(action.itemId)} to favourites`
    case 'setItemNote':
      return `Edited notes on ${title(action.itemId)}`
    case 'setItemSummary':
      // One the app looked up isn't a change Lena made; one she wrote is.
      return action.summary.mine ? `Wrote a summary for ${title(action.itemId)}` : null
    case 'addToSeries': {
      const shelf = placeOf(action.itemId)?.shelf
      const series =
        shelf?.series?.find((each) => each.id === action.targetId) ??
        (shelf && seriesOf(shelf, action.targetId))
      return `Added ${title(action.itemId)} to the ${quoted(series?.title ?? item(action.targetId)?.title)} series`
    }
    case 'removeFromSeries': {
      const shelf = placeOf(action.itemId)?.shelf
      return `Took ${title(action.itemId)} out of the ${quoted(shelf && seriesOf(shelf, action.itemId)?.title)} series`
    }
    case 'rememberAniListIds':
      // Behind the scenes: nothing Lena would recognise as a change.
      return null
    case 'linkAcrossShelves': {
      const target = findSeries(library, action.targetId)?.series.title ?? item(action.targetId)?.title
      return `Linked ${title(action.itemId)} with ${quoted(target)} on another shelf`
    }
    case 'renameSeries':
      return `Renamed series ${seriesName(action.seriesId)} to ${quoted(action.title)}`
    case 'moveSeriesEntry':
      return `Moved ${title(action.itemId)} ${action.direction < 0 ? 'earlier' : 'later'} in the ${seriesName(action.seriesId)} series`
    case 'setSeriesCover':
      return `Made ${title(action.itemId)} the cover of the ${seriesName(action.seriesId)} series`
    case 'addProfileLink':
      return `Added a link to ${title(action.itemId)}`
    case 'deleteProfileLink':
      return `Deleted a link from ${title(action.itemId)}`
    case 'addReferenceFolder':
      return `Added folder ${quoted(action.name)}`
    case 'renameReferenceFolder':
      return `Renamed folder ${folder(action.folderId)} to ${quoted(action.name)}`
    case 'deleteReferenceFolder':
      return `Deleted folder ${folder(action.folderId)}`
    case 'addReferenceImages':
      return `Added ${action.images.length === 1 ? quoted(action.images[0].name) : count(action.images.length, 'image')} to ${folder(action.folderId)}`
    case 'addImagesToFolder':
      return `Added ${images(action.imageIds)} to ${folder(action.folderId)}`
    case 'removeImagesFromFolder':
      return `Took ${images(action.imageIds)} out of ${folder(action.folderId)}`
    case 'moveReferenceImages':
      return `Moved ${images(action.imageIds)} to ${folder(action.toFolderId)}`
    case 'deleteReferenceImages':
      return `Deleted ${images(action.imageIds)}`
    case 'updateReferenceImage':
      return `Edited ${action.changes.note !== undefined ? 'notes on' : 'the source of'} ${image(action.imageId)}`
    case 'renameReferenceImage':
      return `Renamed ${image(action.imageId)} to ${quoted(action.name)}`
    case 'addReferenceTag':
      return `Tagged ${image(action.imageId)} ${quoted(action.tag)}`
    case 'removeReferenceTag':
      return `Removed tag ${quoted(action.tag)} from ${image(action.imageId)}`
  }
}

/** Typing in one box shows up as one change: these actions are grouped by what they edit. */
export function changeGroupKey(action: LibraryAction): string | undefined {
  if (action.kind === 'setItemNote') return `note:${action.itemId}`
  if (action.kind === 'updateReferenceImage') return `image:${action.imageId}`
  return undefined
}

/** "just now", "5 min ago", "3 h ago", "yesterday", or a date like "Dec 1". */
export function timeAgo(at: number, now: number): string {
  const minutes = Math.floor((now - at) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours} h ago`
  if (hours < 48) return 'yesterday'
  return new Date(at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
