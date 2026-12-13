import { fetchSeriesBooks, fetchSeriesClues, findBookWork, seriesMatchFromClues } from './bookSeries'
import { findAniListIds, findFranchise, type FranchiseFound, type FranchiseKind, type StoryElsewhere } from './franchise'
import { seriesMatch, seriesMatchFromBooks, seriesOf, type LibraryItem, type Shelf } from './library'
import { searchSourceFor } from './titleSearch'

/*
 * Find series: checks every loose item already on a shelf with the same rules
 * the add form uses (book series and blurbs, AniList franchises, titles that
 * start the same) and gathers what belongs together into suggestions. It also
 * looks for each one's story on the other shelves (the anime's manga), and for
 * the stories of series here that aren't linked to another shelf yet.
 */

/** Some loose items that seem to belong with a series, or with another item. */
export interface SeriesSuggestion {
  /** The series to join, or the item to start one with. */
  targetId: string
  name: string
  itemIds: string[]
  titles: string[]
}

/** Something on this shelf (a loose item, or a series by its first entry) whose story is on another shelf. */
export interface StoryLink {
  /** The item linked; a series' first entry brings the whole series. */
  fromItemId: string
  /** The series' name, or the item's title. */
  fromName: string
  /** The series (or loose item) on the other shelf. */
  targetId: string
  targetName: string
  shelfName: string
}

type Found = { targetId: string } | undefined

/**
 * What one item seems to belong with: on its own shelf (if `lookHere`), by
 * the shelf's databases and then its title; and on other shelves, through
 * its franchise on AniList.
 */
async function belongsWith(
  shelf: Shelf,
  item: LibraryItem,
  otherShelves: Shelf[],
  lookHere: boolean,
  /** Its AniList entry if known, null if AniList has never heard of it, undefined if not yet asked. */
  aniListId: number | null | undefined,
): Promise<{ here: Found; elsewhere?: StoryElsewhere; failed?: true; aniListId?: number }> {
  const source = searchSourceFor(shelf)
  const kind = franchiseKindOf(source)
  const asked = { id: aniListId ? `anilist-${aniListId}` : `shelf-${item.id}`, title: item.title }
  let found: FranchiseFound = {}
  if (kind !== undefined && aniListId !== null && (kind !== 'novel' || otherShelves.length > 0)) {
    const here = lookHere && kind !== 'novel' ? shelf : undefined
    found = await findFranchise({ here, elsewhere: otherShelves }, asked, kind)
  }
  const here = found.here ?? (lookHere ? await belongsHere(shelf, item, source) : undefined)
  return { here, elsewhere: found.elsewhere, failed: found.failed, aniListId: found.aniListId }
}

/** What AniList is asked about for a shelf: anime, manga, or (on a book shelf) novels. */
function franchiseKindOf(source: ReturnType<typeof searchSourceFor>): FranchiseKind | undefined {
  if (source === 'anime' || source === 'manga') return source
  return source === 'books' ? 'novel' : undefined
}

/** What one item seems to belong with on its own shelf, by book series, then by its title. */
async function belongsHere(shelf: Shelf, item: LibraryItem, source: ReturnType<typeof searchSourceFor>): Promise<Found> {
  try {
    if (source === 'books') {
      const work = await findBookWork(item.title, item.author)
      if (work !== undefined) {
        const inSeries = seriesMatchFromBooks(shelf, item.title, await fetchSeriesBooks(work.workKey))
        if (inSeries !== undefined) return inSeries
        const author = item.author ?? work.author
        const clues = await fetchSeriesClues({ workKey: work.workKey, title: item.title, author })
        const named = await seriesMatchFromClues(shelf, { title: item.title, author }, clues)
        if (named !== undefined) return named
      }
    }
  } catch {
    // A database that can't be reached just leaves the title check below.
  }
  return seriesMatch(shelf, item.title)
}

/**
 * Turns "this item belongs with that one" links into suggestions: chains
 * (Twin → xx → Kakegurui) end at one series or item, and a series already
 * on the shelf is joined rather than a new one started.
 */
export function gatherSuggestions(shelf: Shelf, links: Map<string, string>): SeriesSuggestion[] {
  const placeOf = (id: string) => shelf.items.findIndex((item) => item.id === id)
  const anchorOf = (id: string) => seriesOf(shelf, id)?.id ?? id
  const next = new Map([...links].map(([itemId, targetId]) => [itemId, anchorOf(targetId)]))
  const rootOf = (itemId: string) => {
    const seen: string[] = []
    let current = itemId
    while (next.has(current) && !seen.includes(current)) {
      seen.push(current)
      current = next.get(current) as string
    }
    // Two items pointing at each other: the one earlier on the shelf leads.
    if (seen.includes(current)) return [...seen].sort((a, b) => placeOf(a) - placeOf(b))[0]
    return current
  }
  const groups = new Map<string, string[]>()
  for (const itemId of next.keys()) {
    const root = rootOf(itemId)
    if (root !== itemId) groups.set(root, [...(groups.get(root) ?? []), itemId])
  }
  const titleOf = (id: string) => shelf.items.find((item) => item.id === id)?.title ?? ''
  return [...groups]
    .map(([targetId, itemIds]) => {
      const sorted = itemIds.sort((a, b) => placeOf(a) - placeOf(b))
      return {
        targetId,
        name: shelf.series?.find((series) => series.id === targetId)?.title ?? titleOf(targetId),
        itemIds: sorted,
        titles: sorted.map(titleOf),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Checks each loose item on a shelf, and each series not yet linked to
 * another shelf, one at a time (so AniList isn't asked too much at once),
 * reporting progress. Returns groups for this shelf and links to others.
 */
export async function findSeriesOnShelf(
  shelf: Shelf,
  otherShelves: Shelf[],
  onProgress: (checked: number, total: number) => void,
  isCancelled: () => boolean,
): Promise<{
  groups: SeriesSuggestion[]
  links: StoryLink[]
  /** The names of what couldn't be checked, as AniList was busy or unreachable. */
  unchecked: string[]
  /** AniList entries found for items, to remember so they aren't looked up again. */
  aniListIds: Record<string, number>
}> {
  const loose = shelf.items
    .filter((item) => seriesOf(shelf, item.id) === undefined && item.profile === undefined)
    .map((item) => ({ item, name: item.title, lookHere: true }))
  const unlinkedSeries = (shelf.series ?? [])
    .filter((series) => series.franchiseId === undefined)
    .flatMap((series) => {
      const first = shelf.items.find((item) => item.id === series.entryIds[0])
      return first === undefined ? [] : [{ item: first, name: series.title, lookHere: false }]
    })
  const toCheck = [...loose, ...unlinkedSeries]
  const sameShelf = new Map<string, string>()
  const links: StoryLink[] = []
  const unchecked: string[] = []
  // Finds the AniList entries not already known, many titles to a question.
  const kind = franchiseKindOf(searchSourceFor(shelf))
  const unknown = toCheck.filter(({ item }) => item.aniListId === undefined).map(({ item }) => item.title)
  let lookedUp = new Map<string, number | null>()
  if (kind !== undefined && unknown.length > 0) {
    try {
      lookedUp = await findAniListIds([...new Set(unknown)], kind)
    } catch {
      // Each item is then looked up on its own, as it's checked.
    }
  }
  const aniListIds: Record<string, number> = {}
  for (const [index, { item, name, lookHere }] of toCheck.entries()) {
    if (isCancelled()) break
    const found = await belongsWith(shelf, item, otherShelves, lookHere, item.aniListId ?? lookedUp.get(item.title))
    // Remembered however it was found: many titles at once, or this one on its own.
    if (item.aniListId === undefined && found.aniListId !== undefined) aniListIds[item.id] = found.aniListId
    if (found.failed) unchecked.push(name)
    if (found.here !== undefined && found.here.targetId !== item.id) sameShelf.set(item.id, found.here.targetId)
    const story = found.elsewhere
    // One link per story elsewhere: once one is made, the rest join it.
    if (story !== undefined && !links.some((link) => storyOf(otherShelves, link.targetId) === storyOf(otherShelves, story.targetId))) {
      links.push({ fromItemId: item.id, fromName: name, targetId: story.targetId, targetName: story.name, shelfName: story.shelfName })
    }
    onProgress(index + 1, toCheck.length)
  }
  return { groups: gatherSuggestions(shelf, sameShelf), links, unchecked, aniListIds }
}

/** Which story something on the other shelves is part of: its story, else its series, else itself. */
function storyOf(shelves: Shelf[], id: string): string {
  const series = shelves.flatMap((shelf) => shelf.series ?? []).find((each) => each.id === id || each.entryIds.includes(id))
  return series?.franchiseId ?? series?.id ?? id
}
