// The library's data model and every change that can be made to it.
// A library holds sections (like "Watch"), each section holds shelves (like
// "Animation"), and each shelf holds items. An artist is an item with a
// profile: their links plus shelves of their own (art books, works), so
// shelves can sit inside an item. Separately, the library holds References:
// folders inside folders, and images that can each sit in several folders.
// Only their details live here; the image files are in imageStore.ts.

import type { ColourFamily, ImageColour } from './colours'

export type ItemStatus = 'planned' | 'done'

/** "media" sections track type and status; "artists" sections hold profiles. */
export type SectionKind = 'media' | 'artists'

/**
 * What a shelf holds: "media" items have a status and rating (and maybe a
 * type), "artists" are profiles, "links" are just a title, picture, and
 * link, like reference websites, and "references" opens the References
 * folders instead of holding items.
 */
export type ShelfKind = 'media' | 'artists' | 'links' | 'references'

/** The top of References; images added there have this as their folder. */
export const ROOT_FOLDER_ID = 'root'

export interface ReferenceFolder {
  id: string
  name: string
  /** The folder it sits in, or ROOT_FOLDER_ID for the top level. */
  parentId: string
}

export interface ReferenceImage {
  id: string
  /** The file's name, e.g. "hand.png". */
  name: string
  /** Every folder it appears in; it is stored only once. */
  folderIds: string[]
  /** When it was added, in milliseconds since 1970. */
  addedAt: number
  /** Its size in pixels, saved the first time it loads, so the grid can hold its space. */
  width?: number
  height?: number
  /** Where it came from, e.g. the artist's page. */
  sourceUrl?: string
  /** Words for finding it later, like "hands" or "lighting". */
  tags?: string[]
  /** Lena's own thoughts about it, like what to study. */
  note?: string
  /** When it was last opened large, in milliseconds since 1970. */
  openedAt?: number
  /** Its main colours, worked out the first time it's shown, for finding by colour. */
  colours?: ImageColour[]
}

/** The details of a reference image that can be changed after adding it. */
export type ReferenceImageChanges = Partial<
  Pick<ReferenceImage, 'width' | 'height' | 'sourceUrl' | 'note' | 'openedAt' | 'colours'>
>

export interface References {
  folders: ReferenceFolder[]
  images: ReferenceImage[]
}

export interface StatusLabels {
  done: string
  planned: string
}

export interface ProfileLink {
  id: string
  url: string
  /** Optional name shown instead of the detected platform. */
  label: string
}

export interface Profile {
  links: ProfileLink[]
  shelves: Shelf[]
}

export interface LibraryItem {
  id: string
  title: string
  coverUrl: string
  /** A cover picture Lena uploaded, kept in imageStore under this id; shown instead of coverUrl. */
  coverImageId?: string
  link: string
  /** A book's author, saved when it was picked from the suggestions. */
  author?: string
  /** Its entry on AniList, once known (picked from AniList, or found by Find series), so it isn't looked up again. */
  aniListId?: number
  type?: string
  /** Every type it has, on shelves that allow several (like game genres). */
  types?: string[]
  status?: ItemStatus
  profile?: Profile
  /** When it was added, in milliseconds since 1970. */
  addedAt?: number
  /** Stars out of 5, in halves (0.5 to 5). Only shown once the item is done. */
  rating?: number
  /** Shown in the Favourites tab. */
  favourite?: boolean
  /** Lena's own thoughts about it, to read before a rewatch. */
  note?: string
  /** When the note was last changed, in milliseconds since 1970. */
  noteEditedAt?: number
  /** A few sentences on what it's about, from the database it was found in. */
  summary?: ItemSummary
}

export interface ItemSummary {
  text: string
  /** Where it came from, like "AniList" or "Open Library". */
  source: string
  /** True if Lena wrote it herself. */
  mine?: boolean
}

/** The details of an item that can be changed from its pop-up after adding it. */
export type ItemDetailChanges = Partial<
  Pick<LibraryItem, 'coverUrl' | 'coverImageId' | 'link' | 'type' | 'types'>
>

/** Which items a shelf shows: everything, or only one status. */
export type ShelfFilter = 'all' | ItemStatus

/** "custom" is the order Lena arranges by hand; it's the order items are stored in. */
export type ShelfSort = 'custom' | 'title' | 'rating' | 'favourites'

export const SORT_NAMES: Record<ShelfSort, string> = {
  custom: 'Custom',
  title: 'A–Z',
  rating: 'Top rated',
  favourites: 'Favourites',
}

/** The shelf's sort; anything unknown (like the removed "Newest first") counts as custom. */
export function shelfSort(shelf: Shelf): ShelfSort {
  return shelf.sort !== undefined && shelf.sort in SORT_NAMES ? shelf.sort : 'custom'
}

/** The rating to show: only finished items with a rating have one. */
export function shownRating(item: LibraryItem): number | undefined {
  return item.status === 'done' ? item.rating : undefined
}

export interface Shelf {
  id: string
  name: string
  /** The types an item on this shelf can have; empty means no type. */
  types: string[]
  items: LibraryItem[]
  /** Missing means "all"; shelves saved before filters existed have none. */
  filter?: ShelfFilter
  /** Missing means "custom". */
  sort?: ShelfSort
  /** Missing means it follows its section: artists in an artists section, media otherwise. */
  kind?: ShelfKind
  /** Overrides the section's wording, like "Own / Want" for art books. */
  statusLabels?: StatusLabels
  /** The status new items start with; missing means done. */
  newItemStatus?: ItemStatus
  /** True if an item can have several of the shelf's types at once, like game genres. */
  multipleTypes?: boolean
  /** Items grouped into series (like an anime's seasons), each shown as one card. */
  series?: Series[]
}

/**
 * Items on one shelf grouped together, like an anime's seasons and movies or
 * a book series. The items stay on the shelf; the series lists them in order.
 */
export interface Series {
  id: string
  title: string
  /** Its entries, in the order they're listed. */
  entryIds: string[]
  /** The entry whose cover the series card shows; missing means the first. */
  coverItemId?: string
  /**
   * Shared by series on different shelves that are one story (the anime on
   * Animation, the manga on Webcomics & Manga): they open as one pop-up.
   * Such a series may hold a single entry, the only one on its shelf.
   */
  franchiseId?: string
}

export interface Section {
  id: string
  name: string
  kind: SectionKind
  statusLabels: StatusLabels
  shelves: Shelf[]
}

export const LIBRARY_VERSION = 6

export interface Library {
  version: typeof LIBRARY_VERSION
  sections: Section[]
  references: References
}

export type NewItem = Omit<LibraryItem, 'id'>

export type LibraryAction =
  | { kind: 'addSection'; name: string }
  | { kind: 'renameSection'; sectionId: string; name: string }
  | { kind: 'deleteSection'; sectionId: string }
  | {
      kind: 'addShelf'
      sectionId: string
      name: string
      /** What the shelf holds; missing means it follows its section. */
      holds?: Exclude<ShelfKind, 'references'>
    }
  | { kind: 'addProfileShelf'; itemId: string; name: string }
  | { kind: 'renameShelf'; shelfId: string; name: string }
  | { kind: 'deleteShelf'; shelfId: string }
  | { kind: 'setShelfFilter'; shelfId: string; filter: ShelfFilter }
  | { kind: 'setShelfSort'; shelfId: string; sort: ShelfSort }
  | { kind: 'addShelfType'; shelfId: string; type: string }
  | { kind: 'removeShelfType'; shelfId: string; type: string }
  | { kind: 'moveItem'; itemId: string; targetId: string; position: 'before' | 'after' }
  /**
   * seriesTargetId: a series (or loose item) on the shelf for the new item to join straight away.
   * linkTargetId: a series (or loose item) on another shelf to link it with, as one story.
   */
  | { kind: 'addItem'; shelfId: string; item: NewItem; seriesTargetId?: string; linkTargetId?: string }
  | { kind: 'renameItem'; itemId: string; title: string }
  | { kind: 'editItemDetails'; itemId: string; changes: ItemDetailChanges }
  | { kind: 'deleteItem'; itemId: string }
  | { kind: 'setItemStatus'; itemId: string; status: ItemStatus }
  | { kind: 'setItemRating'; itemId: string; rating: number | undefined }
  | { kind: 'toggleFavourite'; itemId: string }
  | { kind: 'setItemNote'; itemId: string; note: string; editedAt: number }
  | { kind: 'setItemSummary'; itemId: string; summary: ItemSummary }
  /** Adds an item to a series: an existing series, or a new one started with another item (targetId). */
  | { kind: 'addToSeries'; itemId: string; targetId: string }
  | { kind: 'removeFromSeries'; itemId: string }
  | { kind: 'renameSeries'; seriesId: string; title: string }
  /** Notes items' AniList entries, found by Find series, so they aren't looked up again. */
  | { kind: 'rememberAniListIds'; ids: Record<string, number> }
  /** Joins an item to a series, or a loose item, on another shelf: each stays on its own shelf. */
  | { kind: 'linkAcrossShelves'; itemId: string; targetId: string }
  | { kind: 'moveSeriesEntry'; seriesId: string; itemId: string; direction: -1 | 1 }
  | { kind: 'setSeriesCover'; seriesId: string; itemId: string }
  | { kind: 'addProfileLink'; itemId: string; url: string; label: string }
  | { kind: 'deleteProfileLink'; itemId: string; linkId: string }
  | { kind: 'addReferenceFolder'; parentId: string; name: string }
  | { kind: 'renameReferenceFolder'; folderId: string; name: string }
  | { kind: 'deleteReferenceFolder'; folderId: string }
  | {
      kind: 'addReferenceImages'
      folderId: string
      images: Pick<ReferenceImage, 'id' | 'name' | 'addedAt' | 'width' | 'height'>[]
    }
  | { kind: 'addImagesToFolder'; imageIds: string[]; folderId: string }
  | { kind: 'removeImagesFromFolder'; imageIds: string[]; folderId: string }
  | { kind: 'moveReferenceImages'; imageIds: string[]; fromFolderId: string; toFolderId: string }
  | { kind: 'deleteReferenceImages'; imageIds: string[] }
  | { kind: 'updateReferenceImage'; imageId: string; changes: ReferenceImageChanges }
  | { kind: 'renameReferenceImage'; imageId: string; name: string }
  | { kind: 'addReferenceTag'; imageId: string; tag: string }
  | { kind: 'removeReferenceTag'; imageId: string; tag: string }

export const DEFAULT_STATUS_LABELS: StatusLabels = { done: 'Done', planned: 'Planned' }

export function createId(): string {
  return crypto.randomUUID()
}

/** Why a new type can't be added to a shelf, or undefined if it can. */
export function shelfTypeProblem(shelf: Shelf, type: string): string | undefined {
  const name = type.trim()
  if (name === '') return 'Give the type a name.'
  const existing = shelf.types.find((current) => current.toLowerCase() === name.toLowerCase())
  return existing === undefined ? undefined : `“${existing}” is already a type here.`
}

/** The genres game shelves start with; Lena can add more with Edit types. */
export const GAME_GENRES = ['FPS', 'Story / Visual novel', 'Gacha', 'Open world', 'RPG']

/** A games shelf, where each game can have several genres. */
export function createGameShelf(name: string): Shelf {
  return createShelf(name, [...GAME_GENRES], { multipleTypes: true })
}

export function createShelf(
  name: string,
  types: string[] = [],
  options: Pick<Shelf, 'kind' | 'statusLabels' | 'newItemStatus' | 'multipleTypes'> = {},
): Shelf {
  return { id: createId(), name: name.trim(), types, items: [], ...options }
}

/** The Art section's shelves for things not tied to one artist. */
export function createArtResourceShelves(): Shelf[] {
  return [
    createShelf('Art books', [], {
      kind: 'media',
      statusLabels: { done: 'Own', planned: 'Want' },
      newItemStatus: 'planned',
    }),
    createShelf('Tutorials', ['Video', 'Article', 'Image'], {
      kind: 'media',
      statusLabels: { done: 'Done', planned: 'To do' },
      newItemStatus: 'planned',
    }),
    createShelf('Websites', [], { kind: 'links' }),
  ]
}

/** The shelf in Art that opens the References folders. */
export function createReferencesShelf(): Shelf {
  return createShelf('References', [], { kind: 'references' })
}

export function shelfKind(shelf: Shelf, section: Section): ShelfKind {
  return shelf.kind ?? (section.kind === 'artists' ? 'artists' : 'media')
}

export function shelfStatusLabels(shelf: Shelf, section: Section): StatusLabels {
  return shelf.statusLabels ?? section.statusLabels
}

/** A new artist profile starts with these shelves inside it. */
export function createArtistProfile(): Profile {
  return { links: [], shelves: [createShelf('Art books'), createShelf('Works')] }
}

export function createStarterLibrary(): Library {
  const section = (
    name: string,
    kind: SectionKind,
    statusLabels: StatusLabels,
    shelves: Shelf[],
  ): Section => ({ id: createId(), name, kind, statusLabels, shelves })

  return {
    version: LIBRARY_VERSION,
    sections: [
      section('Watch', 'media', { done: 'Watched', planned: 'To watch' }, [
        createShelf('Animation', ['Anime', 'Anime movie', 'Animated show', 'Animated short']),
        createShelf('Live action', ['Movie', 'Show', 'Drama']),
      ]),
      section('Read', 'media', { done: 'Read', planned: 'To read' }, [
        createShelf('Novels', ['Book', 'Web novel']),
        createShelf('Webcomics & Manga', ['Manga', 'Manhua', 'Manhwa', 'Webcomic']),
      ]),
      section('Games', 'media', { done: 'Played', planned: 'To play' }, [
        createGameShelf('AAA games'),
        createGameShelf('Indie games'),
      ]),
      section('Art', 'artists', DEFAULT_STATUS_LABELS, [
        createShelf('Artists', [], { kind: 'artists' }),
        ...createArtResourceShelves(),
        createReferencesShelf(),
      ]),
    ],
    references: { folders: [], images: [] },
  }
}

/** Returns true if the text is a web address starting with http:// or https://. */
export function isWebUrl(text: string): boolean {
  try {
    const url = new URL(text)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

const PLATFORMS: [hostEnding: string, name: string][] = [
  ['twitter.com', 'X (Twitter)'],
  ['x.com', 'X (Twitter)'],
  ['instagram.com', 'Instagram'],
  ['artstation.com', 'ArtStation'],
  ['youtube.com', 'YouTube'],
  ['youtu.be', 'YouTube'],
  ['bsky.app', 'Bluesky'],
  ['tumblr.com', 'Tumblr'],
  ['tiktok.com', 'TikTok'],
  ['patreon.com', 'Patreon'],
  ['cara.app', 'Cara'],
  ['behance.net', 'Behance'],
  ['deviantart.com', 'DeviantArt'],
  ['pixiv.net', 'pixiv'],
  ['gumroad.com', 'Gumroad'],
  ['linktr.ee', 'Linktree'],
]

/** Names the platform a link points to, e.g. "Instagram", or its web address. */
export function platformName(url: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, '')
    const match = PLATFORMS.find(
      ([ending]) => host === ending || host.endsWith(`.${ending}`),
    )
    return match?.[1] ?? host
  } catch {
    return url
  }
}

/** The items a shelf shows, with its filter and sort applied. */
export function visibleItems(shelf: Shelf): LibraryItem[] {
  const filter = shelf.filter ?? 'all'
  return sortedItems(shelf).filter((item) => filter === 'all' || item.status === filter)
}

/** All of a shelf's items in its chosen sort order (the walk-in library shows them all). */
export function sortedItems(shelf: Shelf): LibraryItem[] {
  const items = [...shelf.items]
  switch (shelfSort(shelf)) {
    case 'custom':
      return items
    case 'title':
      return items.sort((a, b) =>
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base', numeric: true }),
      )
    case 'rating':
      // Sorting is stable, so unrated items and ties stay in custom order.
      return items.sort((a, b) => (shownRating(b) ?? 0) - (shownRating(a) ?? 0))
    case 'favourites':
      // Stable too: favourites keep their custom order, and so does everything after them.
      return items.sort((a, b) => Number(b.favourite === true) - Number(a.favourite === true))
  }
}

/** The series an item belongs to on its shelf, if any. */
export function seriesOf(shelf: Shelf, itemId: string): Series | undefined {
  return shelf.series?.find((series) => series.entryIds.includes(itemId))
}

/** What an item could join: the other series on its shelf, then the loose items it could start one with. */
export interface SeriesChoices {
  series: { id: string; title: string }[]
  items: { id: string; title: string }[]
}

export function seriesChoices(shelf: Shelf, itemId: string): SeriesChoices {
  const own = seriesOf(shelf, itemId)
  return {
    series: (shelf.series ?? [])
      .filter((series) => series.id !== own?.id)
      .map(({ id, title }) => ({ id, title })),
    items: shelf.items
      .filter((item) => item.id !== itemId && seriesOf(shelf, item.id) === undefined)
      .map(({ id, title }) => ({ id, title })),
  }
}

/** A title as plain words, no accents or capitals, punctuation as spaces: "Fairy Tail: Zéro" → "fairy tail zero". */
export function titleWords(title: string): string {
  return title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
}

/**
 * The series (or loose item, to start one with) that a new title seems to
 * belong to: one whose name the title starts with, as whole words, like
 * "Fairy Tail: Dragon Cry" with "Fairy Tail". The longest name wins.
 */
export function seriesMatch(shelf: Shelf, title: string): { targetId: string; name: string } | undefined {
  const typed = titleWords(title)
  const candidates = [
    ...(shelf.series ?? []).map((series) => ({ targetId: series.id, name: series.title })),
    ...shelf.items
      .filter((item) => seriesOf(shelf, item.id) === undefined)
      .map((item) => ({ targetId: item.id, name: item.title })),
  ]
  let best: { targetId: string; name: string } | undefined
  for (const candidate of candidates) {
    const name = titleWords(candidate.name)
    if (name === '' || !typed.startsWith(`${name} `)) continue
    if (best === undefined || name.length > titleWords(best.name).length) best = candidate
  }
  return best
}

/**
 * The series (or loose item, to start one with) that a book belongs with,
 * judged by its series' list of books from Open Library, like Red Queen for
 * Glass Sword: a series of yours holding one of the books, or else the
 * earliest of the books you have.
 */
export function seriesMatchFromBooks(
  shelf: Shelf,
  adding: string,
  bookTitles: string[],
): { targetId: string; name: string } | undefined {
  const books = bookTitles.map(titleWords)
  const addingWords = titleWords(adding)
  const place = (title: string) => {
    const words = titleWords(title)
    return words === addingWords ? -1 : books.indexOf(words)
  }
  const yours = (shelf.series ?? []).find((series) =>
    series.entryIds.some((id) => {
      const entry = shelf.items.find((item) => item.id === id)
      return entry !== undefined && place(entry.title) >= 0
    }),
  )
  if (yours) return { targetId: yours.id, name: yours.title }
  const earliest = shelf.items
    .filter((item) => seriesOf(shelf, item.id) === undefined && place(item.title) >= 0)
    .sort((a, b) => place(a.title) - place(b.title))[0]
  return earliest && { targetId: earliest.id, name: earliest.title }
}

/** A series (or loose item) on a shelf, with the books in it. */
export interface SeriesCandidate {
  targetId: string
  name: string
  entries: LibraryItem[]
}

/**
 * A blurb without the titles it only advertises: "the bestselling author of
 * Three Dark Crowns" or "perfect for fans of Red Queen" don't make a book a
 * sequel, so each such phrase is cut up to the next comma or full stop.
 */
function withoutPlugs(text: string): string {
  return text.replace(/\b(author|authors|creator|writer|fans|readers|lovers)\s+of\b[^,.;:!?]*/gi, ' ')
}

/**
 * The series and loose items on a shelf that some text names, like a blurb
 * saying "the sequel to Crier's War": a series counts if its name or any of
 * its books' titles appears, as whole words. The book being added never
 * counts. Your series come first.
 */
export function seriesNamedIn(shelf: Shelf, adding: string, texts: string[]): SeriesCandidate[] {
  const said = texts.map((text) => ` ${titleWords(withoutPlugs(text))} `)
  const addingWords = titleWords(adding)
  const named = (title: string) => {
    const words = titleWords(title)
    return words !== '' && words !== addingWords && said.some((text) => text.includes(` ${words} `))
  }
  const itemsOf = (ids: string[]) => ids.flatMap((id) => shelf.items.find((item) => item.id === id) ?? [])
  const series = (shelf.series ?? [])
    .map((each) => ({ targetId: each.id, name: each.title, entries: itemsOf(each.entryIds) }))
    .filter(({ name, entries }) => named(name) || entries.some((entry) => named(entry.title)))
  const loose = shelf.items
    .filter((item) => seriesOf(shelf, item.id) === undefined && named(item.title))
    .map((item) => ({ targetId: item.id, name: item.title, entries: [item] }))
  return [...series, ...loose]
}

/**
 * The series (or loose item) on a shelf with one of the given names as its
 * title or one of its entries' titles, as whole titles ("Naruto", not
 * "Naruto: Shippuden"). The title being added never counts. Series first.
 */
export function seriesTitledAny(
  shelf: Shelf,
  /** The title being added, which doesn't count as its own series; undefined on other shelves, where it can. */
  adding: string | undefined,
  names: string[],
): { targetId: string; name: string } | undefined {
  const addingWords = adding === undefined ? undefined : titleWords(adding)
  const wanted = new Set(names.map(titleWords).filter((words) => words !== '' && words !== addingWords))
  const isWanted = (title: string) => wanted.has(titleWords(title))
  const series = (shelf.series ?? []).find(
    (each) =>
      isWanted(each.title) ||
      each.entryIds.some((id) => {
        const entry = shelf.items.find((item) => item.id === id)
        return entry !== undefined && isWanted(entry.title)
      }),
  )
  if (series) return { targetId: series.id, name: series.title }
  const loose = shelf.items.find((item) => seriesOf(shelf, item.id) === undefined && isWanted(item.title))
  return loose && { targetId: loose.id, name: loose.title }
}

/** True if two author names are the same person, ignoring capitals and accents. */
export function sameAuthor(first: string | undefined, second: string | undefined): boolean {
  return first !== undefined && second !== undefined && titleWords(first) === titleWords(second)
}

/** A series and its shelf, found by the series' id. */
export function findSeries(
  library: Library,
  seriesId: string,
): { shelf: Shelf; series: Series; entries: LibraryItem[] } | undefined {
  for (const section of library.sections) {
    for (const shelf of section.shelves) {
      const series = shelf.series?.find((each) => each.id === seriesId)
      if (series) {
        const entries = series.entryIds.flatMap(
          (id) => shelf.items.find((item) => item.id === id) ?? [],
        )
        return { shelf, series, entries }
      }
    }
  }
  return undefined
}

/** One shelf's part of a series, with where it is. */
export interface SeriesOnShelf {
  section: Section
  shelf: Shelf
  series: Series
  entries: LibraryItem[]
}

/** Every shelf a series spans (its own first, then in library order), with each shelf's entries. */
export function seriesAcrossShelves(library: Library, seriesId: string): SeriesOnShelf[] {
  const parts: SeriesOnShelf[] = []
  for (const section of library.sections) {
    for (const shelf of section.shelves) {
      for (const series of shelf.series ?? []) {
        parts.push({
          section,
          shelf,
          series,
          entries: series.entryIds.flatMap((id) => shelf.items.find((item) => item.id === id) ?? []),
        })
      }
    }
  }
  const own = parts.find((part) => part.series.id === seriesId)
  if (own === undefined) return []
  if (own.series.franchiseId === undefined) return [own]
  return [own, ...parts.filter((part) => part !== own && part.series.franchiseId === own.series.franchiseId)]
}

/** The other shelves stories can be linked across: media shelves, not artists. */
export function otherMediaShelves(library: Library, shelfId: string): Shelf[] {
  return library.sections
    .filter((section) => section.kind === 'media')
    .flatMap((section) => section.shelves)
    .filter((shelf) => shelf.id !== shelfId)
}

/** Something on another shelf an item could be linked with. */
export interface LinkChoice {
  /** A series' id, or a loose item's. */
  targetId: string
  title: string
  /** Where it is, like "Watch › Animation". */
  where: string
}

/**
 * What an item could be linked with on other shelves: their series (one
 * choice per story, wherever it spans) and loose items. Not what it's already
 * linked with, and not artists.
 */
export function linkChoices(library: Library, itemId: string): LinkChoice[] {
  const ownShelf = findShelfOfItem(library, itemId)
  if (ownShelf === undefined) return []
  const ownStory = seriesOf(ownShelf, itemId)?.franchiseId
  const choices: LinkChoice[] = []
  const storyChoice = new Map<string, LinkChoice>()
  for (const section of library.sections) {
    for (const shelf of section.shelves) {
      if (shelf.id === ownShelf.id) continue
      const where = `${section.name} › ${shelf.name}`
      for (const series of shelf.series ?? []) {
        const story = series.franchiseId
        if (story !== undefined && story === ownStory) continue
        const already = story === undefined ? undefined : storyChoice.get(story)
        if (already) {
          already.where += ` · ${where}`
          continue
        }
        const choice = { targetId: series.id, title: series.title, where }
        choices.push(choice)
        if (story !== undefined) storyChoice.set(story, choice)
      }
      for (const item of shelf.items) {
        if (item.profile === undefined && seriesOf(shelf, item.id) === undefined) {
          choices.push({ targetId: item.id, title: item.title, where })
        }
      }
    }
  }
  return choices
}

/** One card on a shelf: a single item, or a whole series. */
export type ShelfCard =
  | { kind: 'item'; item: LibraryItem }
  | {
      kind: 'series'
      series: Series
      /** Its entries, in the series' order. */
      entries: LibraryItem[]
      /** The entry whose cover the card shows. */
      cover: LibraryItem
      /** How many entries are done (watched, read, played). */
      done: number
    }

/**
 * The cards a shelf shows, with its filter and sort applied. A series is one
 * card, standing where its first entry is in the shelf's own order; it shows
 * under a filter if any of its entries matches.
 */
export function shelfCards(shelf: Shelf): ShelfCard[] {
  const byId = new Map(shelf.items.map((item) => [item.id, item]))
  const placed = new Set<string>()
  const cards: ShelfCard[] = []
  for (const item of shelf.items) {
    const series = seriesOf(shelf, item.id)
    if (!series) {
      cards.push({ kind: 'item', item })
      continue
    }
    if (placed.has(series.id)) continue
    placed.add(series.id)
    const entries = series.entryIds.flatMap((id) => byId.get(id) ?? [])
    const cover = entries.find((entry) => entry.id === series.coverItemId) ?? entries[0]
    const done = entries.filter((entry) => entry.status === 'done').length
    cards.push({ kind: 'series', series, entries, cover, done })
  }
  const filter = shelf.filter ?? 'all'
  const shown = cards.filter((card) =>
    filter === 'all'
      ? true
      : card.kind === 'item'
        ? card.item.status === filter
        : card.entries.some((entry) => entry.status === filter),
  )
  const title = (card: ShelfCard) => (card.kind === 'item' ? card.item.title : card.series.title)
  const rating = (card: ShelfCard) =>
    card.kind === 'item'
      ? (shownRating(card.item) ?? 0)
      : Math.max(0, ...card.entries.map((entry) => shownRating(entry) ?? 0))
  const favourite = (card: ShelfCard) =>
    card.kind === 'item' ? card.item.favourite === true : card.entries.some((entry) => entry.favourite)
  switch (shelfSort(shelf)) {
    case 'custom':
      return shown
    case 'title':
      return shown.sort((a, b) =>
        title(a).localeCompare(title(b), undefined, { sensitivity: 'base', numeric: true }),
      )
    case 'rating':
      // Sorting is stable, so unrated cards and ties stay in custom order.
      return shown.sort((a, b) => rating(b) - rating(a))
    case 'favourites':
      return shown.sort((a, b) => Number(favourite(b)) - Number(favourite(a)))
  }
}

/** Takes an item out of every series on a shelf, ending any series left with one entry. */
function withoutEntry(series: Series[], itemId: string): Series[] {
  return series
    .map((each) => ({
      ...each,
      entryIds: each.entryIds.filter((id) => id !== itemId),
      coverItemId: each.coverItemId === itemId ? undefined : each.coverItemId,
    }))
    // A series shared with another shelf can be the only one of its story here.
    .filter((each) => each.entryIds.length > (each.franchiseId === undefined ? 1 : 0))
}

/** Changes the series on whichever shelf holds a series with this id. */
function updateSeries(library: Library, seriesId: string, change: (series: Series) => Series): Library {
  return updateAllShelves(library, (shelves) =>
    shelves.map((shelf) =>
      shelf.series?.some((each) => each.id === seriesId)
        ? { ...shelf, series: shelf.series.map((each) => (each.id === seriesId ? change(each) : each)) }
        : shelf,
    ),
  )
}

/**
 * "Light novel" means Japanese novels only, and Lena reads Chinese and other
 * web novels too, so the type is called "Web novel": on shelves, and on what
 * was tagged with it.
 */
export function renameLightNovels(library: Library): Library {
  const renamed = (types: string[]) => [
    ...new Set(types.map((type) => (type === 'Light novel' ? 'Web novel' : type))),
  ]
  const hasOldName = (types: string[] | undefined) => types?.includes('Light novel') === true
  return updateAllShelves(library, (shelves) =>
    shelves.map((shelf) =>
      hasOldName(shelf.types) || shelf.items.some((item) => hasOldName(item.types))
        ? {
            ...shelf,
            types: renamed(shelf.types),
            items: shelf.items.map((item) =>
              item.types !== undefined && hasOldName(item.types) ? { ...item, types: renamed(item.types) } : item,
            ),
          }
        : shelf,
    ),
  )
}

/**
 * Gives a date to items added before dates were recorded: `now`, one
 * millisecond apart in shelf order, so the dates match the order they were added.
 */
export function stampMissingDates(library: Library, now: number): Library {
  return updateAllShelves(library, (shelves) =>
    shelves.map((shelf) => ({
      ...shelf,
      items: shelf.items.map((item, index) =>
        item.addedAt === undefined ? { ...item, addedAt: now + index } : item,
      ),
    })),
  )
}

/** A shelf by its id, including shelves inside artist pages. */
export function findShelf(library: Library, shelfId: string): Shelf | undefined {
  const search = (shelves: Shelf[]): Shelf | undefined => {
    for (const shelf of shelves) {
      if (shelf.id === shelfId) return shelf
      for (const item of shelf.items) {
        const inside = item.profile && search(item.profile.shelves)
        if (inside) return inside
      }
    }
    return undefined
  }
  for (const section of library.sections) {
    const found = search(section.shelves)
    if (found) return found
  }
  return undefined
}

/** The shelf an item sits on, including shelves inside artist pages. */
export function findShelfOfItem(library: Library, itemId: string): Shelf | undefined {
  const search = (shelves: Shelf[]): Shelf | undefined => {
    for (const shelf of shelves) {
      for (const item of shelf.items) {
        if (item.id === itemId) return shelf
        const inside = item.profile && search(item.profile.shelves)
        if (inside) return inside
      }
    }
    return undefined
  }
  for (const section of library.sections) {
    const found = search(section.shelves)
    if (found) return found
  }
  return undefined
}

/**
 * The ids of every stored picture the library uses: reference images and
 * uploaded covers (including on artist pages). Anything else in storage is
 * left over and can be tidied away.
 */
export function usedImageIds(library: Library): Set<string> {
  const used = new Set(library.references.images.map((image) => image.id))
  const visit = (shelves: Shelf[]) => {
    for (const shelf of shelves) {
      for (const item of shelf.items) {
        if (item.coverImageId) used.add(item.coverImageId)
        visit(item.profile?.shelves ?? [])
      }
    }
  }
  library.sections.forEach((section) => visit(section.shelves))
  return used
}

/** A title reduced to letters and digits, lowercase and without accents, for comparing. */
function comparableTitle(title: string): string {
  return title
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

/**
 * An item already in the library with the same title (ignoring capitals,
 * accents, and punctuation), and where it is, like "Watch › Animation".
 * Only the whole title counts, so a sequel or spin-off doesn't.
 */
export function findSameTitle(
  library: Library,
  title: string,
): { item: LibraryItem; where: string } | undefined {
  const wanted = comparableTitle(title)
  if (wanted === '') return undefined
  type Found = { item: LibraryItem; where: string }
  const search = (shelves: Shelf[], place: string): Found | undefined => {
    for (const shelf of shelves) {
      const where = `${place} › ${shelf.name}`
      for (const item of shelf.items) {
        if (comparableTitle(item.title) === wanted) return { item, where }
        const inside = item.profile && search(item.profile.shelves, `${where} › ${item.title}`)
        if (inside) return inside
      }
    }
    return undefined
  }
  for (const section of library.sections) {
    const found = search(section.shelves, section.name)
    if (found) return found
  }
  return undefined
}

/** Finds an item anywhere in the library, including inside artist profiles. */
export function findItem(library: Library, itemId: string): LibraryItem | undefined {
  return findShelfOfItem(library, itemId)?.items.find((item) => item.id === itemId)
}

/** Applies a change to every list of shelves, including those inside profiles. */
function updateShelfLists(shelves: Shelf[], change: (shelves: Shelf[]) => Shelf[]): Shelf[] {
  return change(shelves).map((shelf) => ({
    ...shelf,
    items: shelf.items.map((item) =>
      item.profile
        ? {
            ...item,
            profile: { ...item.profile, shelves: updateShelfLists(item.profile.shelves, change) },
          }
        : item,
    ),
  }))
}

/** Every shelf, including shelves inside artist pages. */
function everyShelf(library: Library): Shelf[] {
  const within = (shelves: Shelf[]): Shelf[] =>
    shelves.flatMap((shelf) => [shelf, ...shelf.items.flatMap((item) => within(item.profile?.shelves ?? []))])
  return library.sections.flatMap((section) => within(section.shelves))
}

function updateAllShelves(library: Library, change: (shelves: Shelf[]) => Shelf[]): Library {
  return {
    ...library,
    sections: library.sections.map((section) => ({
      ...section,
      shelves: updateShelfLists(section.shelves, change),
    })),
  }
}

function updateShelf(library: Library, shelfId: string, change: (shelf: Shelf) => Shelf): Library {
  return updateAllShelves(library, (shelves) =>
    shelves.map((shelf) => (shelf.id === shelfId ? change(shelf) : shelf)),
  )
}

function updateItem(
  library: Library,
  itemId: string,
  change: (item: LibraryItem) => LibraryItem,
): Library {
  return updateAllShelves(library, (shelves) =>
    shelves.map((shelf) => ({
      ...shelf,
      items: shelf.items.map((item) => (item.id === itemId ? change(item) : item)),
    })),
  )
}

function updateProfile(
  library: Library,
  itemId: string,
  change: (profile: Profile) => Profile,
): Library {
  return updateItem(library, itemId, (item) =>
    item.profile ? { ...item, profile: change(item.profile) } : item,
  )
}

/**
 * Links an item with a series (or loose item) on another shelf. The target's
 * series is marked as one story; on the item's shelf it joins that story's
 * series, or starts one holding just it.
 */
function linkAcrossShelves(library: Library, itemId: string, targetId: string): Library {
  const itemShelf = findShelfOfItem(library, itemId)
  const found = findSeries(library, targetId)
  const targetShelf = found?.shelf ?? findShelfOfItem(library, targetId)
  if (itemShelf === undefined || targetShelf === undefined || itemId === targetId) return library
  if (itemShelf.id === targetShelf.id) return changeLibrary(library, { kind: 'addToSeries', itemId, targetId })
  const startedWith = targetShelf.items.find((item) => item.id === targetId)
  const target: Series = found?.series ??
    seriesOf(targetShelf, targetId) ?? { id: createId(), title: startedWith?.title ?? '', entryIds: [targetId] }
  const story = target.franchiseId ?? target.id
  const marked = updateShelf(library, targetShelf.id, (shelf) => {
    const others = (shelf.series ?? []).filter((series) => series.id !== target.id)
    return { ...shelf, series: [...others, { ...target, franchiseId: story }] }
  })
  return updateShelf(marked, itemShelf.id, (shelf) => {
    const own = seriesOf(shelf, itemId)
    const storyHere = shelf.series?.some((series) => series.franchiseId === story) === true
    // An item already in a series of its own here brings the whole series into the story.
    if (own !== undefined && own.franchiseId === undefined && !storyHere) {
      return {
        ...shelf,
        series: (shelf.series ?? []).map((series) => (series === own ? { ...own, franchiseId: story } : series)),
      }
    }
    const others = withoutEntry(shelf.series ?? [], itemId)
    const here = others.find((series) => series.franchiseId === story)
    return {
      ...shelf,
      series: here
        ? others.map((series) => (series === here ? { ...here, entryIds: [...here.entryIds, itemId] } : series))
        : [...others, { id: createId(), title: target.title, entryIds: [itemId], franchiseId: story }],
    }
  })
}

/**
 * A story left on one shelf is an ordinary series again (or none, with a
 * single entry), so nothing points at a part that's gone.
 */
function tidyStories(library: Library): Library {
  const shelvesPerStory = new Map<string, number>()
  for (const series of everyShelf(library).flatMap((shelf) => shelf.series ?? [])) {
    if (series.franchiseId !== undefined) {
      shelvesPerStory.set(series.franchiseId, (shelvesPerStory.get(series.franchiseId) ?? 0) + 1)
    }
  }
  const alone = [...shelvesPerStory].filter(([, count]) => count < 2).map(([story]) => story)
  if (alone.length === 0) return library
  return updateAllShelves(library, (shelves) =>
    shelves.map((shelf) =>
      shelf.series?.some((series) => alone.includes(series.franchiseId ?? '')) === true
        ? {
            ...shelf,
            series: shelf.series.flatMap((series) => {
              if (!alone.includes(series.franchiseId ?? '')) return [series]
              return series.entryIds.length > 1 ? [{ ...series, franchiseId: undefined }] : []
            }),
          }
        : shelf,
    ),
  )
}

/** Applies one change and returns a new library; the old one is left untouched. */
export function libraryReducer(library: Library, action: LibraryAction): Library {
  return tidyStories(changeLibrary(library, action))
}

function changeLibrary(library: Library, action: LibraryAction): Library {
  switch (action.kind) {
    case 'addSection':
      return {
        ...library,
        sections: [
          ...library.sections,
          {
            id: createId(),
            name: action.name.trim(),
            kind: 'media',
            statusLabels: DEFAULT_STATUS_LABELS,
            shelves: [],
          },
        ],
      }
    case 'renameSection':
      return {
        ...library,
        sections: library.sections.map((section) =>
          section.id === action.sectionId ? { ...section, name: action.name.trim() } : section,
        ),
      }
    case 'deleteSection':
      return {
        ...library,
        sections: library.sections.filter((section) => section.id !== action.sectionId),
      }
    case 'addShelf':
      return {
        ...library,
        sections: library.sections.map((section) =>
          section.id === action.sectionId
            ? {
                ...section,
                shelves: [
                  ...section.shelves,
                  createShelf(action.name, [], action.holds ? { kind: action.holds } : {}),
                ],
              }
            : section,
        ),
      }
    case 'addProfileShelf':
      return updateProfile(library, action.itemId, (profile) => ({
        ...profile,
        shelves: [...profile.shelves, createShelf(action.name)],
      }))
    case 'renameShelf':
      return updateShelf(library, action.shelfId, (shelf) => ({
        ...shelf,
        name: action.name.trim(),
      }))
    case 'addShelfType':
      return updateShelf(library, action.shelfId, (shelf) =>
        shelfTypeProblem(shelf, action.type) === undefined
          ? { ...shelf, types: [...shelf.types, action.type.trim()] }
          : shelf,
      )
    case 'removeShelfType':
      // Items keep a removed type; it just stops being offered for new ones.
      return updateShelf(library, action.shelfId, (shelf) => ({
        ...shelf,
        types: shelf.types.filter((type) => type !== action.type),
      }))
    case 'setShelfSort':
      return updateShelf(library, action.shelfId, (shelf) => ({ ...shelf, sort: action.sort }))
    case 'moveItem':
      return updateAllShelves(library, (shelves) =>
        shelves.map((shelf) => {
          if (!shelf.items.some((item) => item.id === action.itemId)) return shelf
          // A series moves (and is moved around) as a whole: all its entries together.
          const block = (id: string) => seriesOf(shelf, id)?.entryIds ?? [id]
          const movingIds = block(action.itemId)
          const targetIds = block(action.targetId)
          if (movingIds.includes(action.targetId)) return shelf
          const moving = shelf.items.filter((item) => movingIds.includes(item.id))
          const rest = shelf.items.filter((item) => !movingIds.includes(item.id))
          const targetIndexes = rest.flatMap((item, index) => (targetIds.includes(item.id) ? [index] : []))
          if (targetIndexes.length === 0) return shelf
          const insertAt =
            action.position === 'before' ? targetIndexes[0] : targetIndexes[targetIndexes.length - 1] + 1
          return { ...shelf, items: [...rest.slice(0, insertAt), ...moving, ...rest.slice(insertAt)] }
        }),
      )
    case 'setShelfFilter':
      return updateShelf(library, action.shelfId, (shelf) => ({ ...shelf, filter: action.filter }))
    case 'deleteShelf':
      return updateAllShelves(library, (shelves) =>
        shelves.filter((shelf) => shelf.id !== action.shelfId),
      )
    case 'addItem': {
      const item: LibraryItem = {
        ...action.item,
        id: createId(),
        title: action.item.title.trim(),
        coverUrl: action.item.coverUrl.trim(),
        link: action.item.link.trim(),
        addedAt: Date.now(),
      }
      const added = updateShelf(library, action.shelfId, (shelf) => ({
        ...shelf,
        items: [...shelf.items, item],
      }))
      const joined =
        action.seriesTargetId === undefined
          ? added
          : changeLibrary(added, { kind: 'addToSeries', itemId: item.id, targetId: action.seriesTargetId })
      return action.linkTargetId === undefined
        ? joined
        : linkAcrossShelves(joined, item.id, action.linkTargetId)
    }
    case 'setItemSummary':
      return updateItem(library, action.itemId, (item) => ({ ...item, summary: action.summary }))
    case 'renameItem':
      return updateItem(library, action.itemId, (item) => ({
        ...item,
        title: action.title.trim(),
      }))
    case 'editItemDetails': {
      const { coverUrl, coverImageId, link, type, types } = action.changes
      return updateItem(library, action.itemId, (item) => {
        const changed: LibraryItem = {
          ...item,
          ...(coverUrl !== undefined && { coverUrl: coverUrl.trim() }),
          ...(coverImageId !== undefined && { coverImageId }),
          ...(link !== undefined && { link: link.trim() }),
          ...(type !== undefined && { type }),
          ...(types !== undefined && { types }),
        }
        // An empty id means the uploaded picture was removed.
        if (changed.coverImageId === '') delete changed.coverImageId
        return changed
      })
    }
    case 'deleteItem':
      return updateAllShelves(library, (shelves) =>
        shelves.map((shelf) => ({
          ...shelf,
          items: shelf.items.filter((item) => item.id !== action.itemId),
          ...(shelf.series && { series: withoutEntry(shelf.series, action.itemId) }),
        })),
      )
    case 'setItemStatus':
      return updateItem(library, action.itemId, (item) => ({ ...item, status: action.status }))
    case 'setItemRating':
      return updateItem(library, action.itemId, (item) => ({ ...item, rating: action.rating }))
    case 'toggleFavourite':
      return updateItem(library, action.itemId, (item) => ({ ...item, favourite: !item.favourite }))
    case 'setItemNote':
      return updateItem(library, action.itemId, (item) => ({
        ...item,
        note: action.note,
        noteEditedAt: action.editedAt,
      }))
    case 'addToSeries':
      return updateAllShelves(library, (shelves) =>
        shelves.map((shelf) => {
          const has = (id: string) => shelf.items.some((item) => item.id === id)
          if (!has(action.itemId) || action.itemId === action.targetId) return shelf
          const series = shelf.series ?? []
          const target =
            series.find((each) => each.id === action.targetId) ?? seriesOf(shelf, action.targetId)
          if (target?.entryIds.includes(action.itemId)) return shelf
          const others = withoutEntry(series, action.itemId)
          if (target) {
            return {
              ...shelf,
              series: others.map((each) =>
                each.id === target.id ? { ...each, entryIds: [...each.entryIds, action.itemId] } : each,
              ),
            }
          }
          const startedWith = shelf.items.find((item) => item.id === action.targetId)
          if (!startedWith) return shelf
          return {
            ...shelf,
            series: [
              ...others,
              { id: createId(), title: startedWith.title, entryIds: [startedWith.id, action.itemId] },
            ],
          }
        }),
      )
    case 'removeFromSeries':
      return updateAllShelves(library, (shelves) =>
        shelves.map((shelf) =>
          shelf.series ? { ...shelf, series: withoutEntry(shelf.series, action.itemId) } : shelf,
        ),
      )
    case 'renameSeries': {
      if (action.title.trim() === '') return library
      // Renaming one shelf's part renames the story on every shelf.
      return seriesAcrossShelves(library, action.seriesId).reduce(
        (renamed, part) =>
          updateSeries(renamed, part.series.id, (series) => ({ ...series, title: action.title.trim() })),
        library,
      )
    }
    case 'linkAcrossShelves':
      return linkAcrossShelves(library, action.itemId, action.targetId)
    case 'rememberAniListIds':
      return updateAllShelves(library, (shelves) =>
        shelves.map((shelf) =>
          shelf.items.some((item) => action.ids[item.id] !== undefined)
            ? {
                ...shelf,
                items: shelf.items.map((item) =>
                  action.ids[item.id] === undefined ? item : { ...item, aniListId: action.ids[item.id] },
                ),
              }
            : shelf,
        ),
      )
    case 'moveSeriesEntry':
      return updateSeries(library, action.seriesId, (series) => {
        const from = series.entryIds.indexOf(action.itemId)
        const to = from + action.direction
        if (from < 0 || to < 0 || to >= series.entryIds.length) return series
        const entryIds = series.entryIds.filter((id) => id !== action.itemId)
        entryIds.splice(to, 0, action.itemId)
        return { ...series, entryIds }
      })
    case 'setSeriesCover':
      return updateSeries(library, action.seriesId, (series) =>
        series.entryIds.includes(action.itemId) ? { ...series, coverItemId: action.itemId } : series,
      )
    case 'addProfileLink':
      return updateProfile(library, action.itemId, (profile) => ({
        ...profile,
        links: [
          ...profile.links,
          { id: createId(), url: action.url.trim(), label: action.label.trim() },
        ],
      }))
    case 'deleteProfileLink':
      return updateProfile(library, action.itemId, (profile) => ({
        ...profile,
        links: profile.links.filter((link) => link.id !== action.linkId),
      }))
    case 'addReferenceFolder':
    case 'renameReferenceFolder':
    case 'deleteReferenceFolder':
    case 'addReferenceImages':
    case 'addImagesToFolder':
    case 'removeImagesFromFolder':
    case 'moveReferenceImages':
    case 'deleteReferenceImages':
    case 'updateReferenceImage':
    case 'renameReferenceImage':
    case 'addReferenceTag':
    case 'removeReferenceTag':
      return { ...library, references: referencesReducer(library.references, action) }
  }
}

type ReferenceAction = Extract<
  LibraryAction,
  {
    kind:
      | 'addReferenceFolder'
      | 'renameReferenceFolder'
      | 'deleteReferenceFolder'
      | 'addReferenceImages'
      | 'addImagesToFolder'
      | 'removeImagesFromFolder'
      | 'moveReferenceImages'
      | 'deleteReferenceImages'
      | 'updateReferenceImage'
      | 'renameReferenceImage'
      | 'addReferenceTag'
      | 'removeReferenceTag'
  }
>

/** Every change to References: folders, and which folders each image sits in. */
function referencesReducer(references: References, action: ReferenceAction): References {
  const { folders, images } = references
  switch (action.kind) {
    case 'addReferenceFolder':
      return {
        ...references,
        folders: [
          ...folders,
          { id: createId(), name: action.name.trim(), parentId: action.parentId },
        ],
      }
    case 'renameReferenceFolder':
      return {
        ...references,
        folders: folders.map((folder) =>
          folder.id === action.folderId ? { ...folder, name: action.name.trim() } : folder,
        ),
      }
    case 'deleteReferenceFolder': {
      // The folder and every folder inside it, however deep.
      const gone = new Set([action.folderId, ...folderDescendants(folders, action.folderId)])
      return {
        folders: folders.filter((folder) => !gone.has(folder.id)),
        images: images
          .map((image) => ({
            ...image,
            folderIds: image.folderIds.filter((folderId) => !gone.has(folderId)),
          }))
          // An image that was only in those folders goes too.
          .filter((image) => image.folderIds.length > 0),
      }
    }
    case 'addReferenceImages':
      return {
        ...references,
        images: [
          ...images,
          ...action.images.map((image) => ({ ...image, folderIds: [action.folderId] })),
        ],
      }
    case 'addImagesToFolder':
      return {
        ...references,
        images: changeImages(images, action.imageIds, (folderIds) => [
          ...folderIds,
          action.folderId,
        ]),
      }
    case 'removeImagesFromFolder':
      return {
        ...references,
        images: changeImages(images, action.imageIds, (folderIds) =>
          folderIds.filter((id) => id !== action.folderId),
        ),
      }
    case 'moveReferenceImages':
      return {
        ...references,
        images: changeImages(images, action.imageIds, (folderIds) => [
          ...folderIds.filter((id) => id !== action.fromFolderId),
          action.toFolderId,
        ]),
      }
    case 'deleteReferenceImages':
      return {
        ...references,
        images: images.filter((image) => !action.imageIds.includes(image.id)),
      }
    case 'updateReferenceImage':
      return {
        ...references,
        images: images.map((image) =>
          image.id === action.imageId ? { ...image, ...action.changes } : image,
        ),
      }
    case 'renameReferenceImage': {
      const name = action.name.trim()
      if (name === '') return references
      return {
        ...references,
        images: images.map((image) => (image.id === action.imageId ? { ...image, name } : image)),
      }
    }
    case 'addReferenceTag': {
      const typed = action.tag.trim()
      if (typed === '') return references
      // "Hands" joins an existing "hands" tag rather than starting a second one.
      const tag =
        allReferenceTags(references).find((used) => used.toLowerCase() === typed.toLowerCase()) ??
        typed
      return {
        ...references,
        images: images.map((image) =>
          image.id === action.imageId && !(image.tags ?? []).includes(tag)
            ? { ...image, tags: [...(image.tags ?? []), tag] }
            : image,
        ),
      }
    }
    case 'removeReferenceTag':
      return {
        ...references,
        images: images.map((image) =>
          image.id === action.imageId
            ? { ...image, tags: (image.tags ?? []).filter((tag) => tag !== action.tag) }
            : image,
        ),
      }
  }
}

/** Ways to order all reference images. */
export type ReferenceSort = 'newest' | 'opened' | 'oldest'

export const REFERENCE_SORT_NAMES: Record<ReferenceSort, string> = {
  newest: 'Newest first',
  opened: 'Recently opened',
  oldest: 'Oldest first',
}

/**
 * Orders images by when they were added or last opened. Images never opened
 * come after opened ones, newest first; ties keep the most recently added first.
 */
export function sortReferenceImages(
  images: ReferenceImage[],
  sort: ReferenceSort,
): ReferenceImage[] {
  const newestFirst = images
    .map((image, index) => ({ image, index }))
    .sort((a, b) => b.image.addedAt - a.image.addedAt || b.index - a.index)
    .map(({ image }) => image)
  if (sort === 'oldest') return newestFirst.reverse()
  if (sort === 'newest') return newestFirst
  return newestFirst
    .map((image, index) => ({ image, index }))
    .sort((a, b) => (b.image.openedAt ?? 0) - (a.image.openedAt ?? 0) || a.index - b.index)
    .map(({ image }) => image)
}

/** A colour counts as standing out in an image when it covers at least this share. */
const STANDS_OUT = 0.1

/** The images where a colour stands out, from all folders, those with the most of it first. */
export function imagesWithColour(references: References, family: ColourFamily): ReferenceImage[] {
  const shareOf = (image: ReferenceImage) =>
    image.colours?.find((colour) => colour.family === family)?.share ?? 0
  return references.images
    .filter((image) => shareOf(image) >= STANDS_OUT)
    .sort((first, second) => shareOf(second) - shareOf(first))
}

/** The images that have every one of the given tags, from all folders. */
export function imagesWithTags(references: References, tags: string[]): ReferenceImage[] {
  return references.images.filter((image) => tags.every((tag) => image.tags?.includes(tag)))
}

/** Each tag used, with how many images have it, in A–Z order. */
export function tagCounts(references: References): { tag: string; count: number }[] {
  return allReferenceTags(references).map((tag) => ({
    tag,
    count: references.images.filter((image) => image.tags?.includes(tag)).length,
  }))
}

/** Every tag used on any image, each once, in A–Z order. */
export function allReferenceTags(references: References): string[] {
  const tags = new Set(references.images.flatMap((image) => image.tags ?? []))
  return [...tags].sort((first, second) => first.localeCompare(second))
}

/**
 * Changes the folders of the given images, never listing a folder twice,
 * and drops any image left in no folder at all.
 */
function changeImages(
  images: ReferenceImage[],
  imageIds: string[],
  change: (folderIds: string[]) => string[],
): ReferenceImage[] {
  return images
    .map((image) =>
      imageIds.includes(image.id)
        ? { ...image, folderIds: [...new Set(change(image.folderIds))] }
        : image,
    )
    .filter((image) => image.folderIds.length > 0)
}

/** The ids of every folder inside a folder, at any depth. */
function folderDescendants(folders: ReferenceFolder[], folderId: string): string[] {
  return folders
    .filter((folder) => folder.parentId === folderId)
    .flatMap((child) => [child.id, ...folderDescendants(folders, child.id)])
}

/** The folders from the top down to this one (empty for the top of References). */
export function folderPath(references: References, folderId: string): ReferenceFolder[] {
  const path: ReferenceFolder[] = []
  let current = references.folders.find((folder) => folder.id === folderId)
  while (current !== undefined) {
    path.unshift(current)
    const parentId = current.parentId
    current = references.folders.find((folder) => folder.id === parentId)
  }
  return path
}

export function childFolders(references: References, parentId: string): ReferenceFolder[] {
  return references.folders.filter((folder) => folder.parentId === parentId)
}

export function imagesInFolder(references: References, folderId: string): ReferenceImage[] {
  return references.images.filter((image) => image.folderIds.includes(folderId))
}

/** How many images are in a folder and the folders inside it, each counted once. */
export function folderDescendantCount(references: References, folderId: string): number {
  const inside = new Set([folderId, ...folderDescendants(references.folders, folderId)])
  return references.images.filter((image) => image.folderIds.some((id) => inside.has(id))).length
}

/** A folder's full path as text, e.g. "Anatomy › Hands"; the top is "References". */
export function folderLabel(references: References, folderId: string): string {
  const path = folderPath(references, folderId)
  return path.length === 0 ? 'References' : path.map((folder) => folder.name).join(' › ')
}

/**
 * Every folder with its full path, in path order, for picking one from a
 * list; the top level comes first.
 */
export function folderChoices(references: References): { id: string; label: string }[] {
  return [
    { id: ROOT_FOLDER_ID, label: 'References (top level)' },
    ...references.folders
      .map((folder) => ({ id: folder.id, label: folderLabel(references, folder.id) }))
      .sort((first, second) => first.label.localeCompare(second.label)),
  ]
}
