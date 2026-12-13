import { sameAuthor, seriesNamedIn, type SeriesCandidate, type Shelf } from './library'
import { googleBooksTexts, openLibraryDescription } from './summaries'

/*
 * Which series a book is in. Open Library links many books (Glass Sword) to
 * their series (Red Queen) and lists each series' books. For the many it
 * doesn't, the book's blurb or an edition's series note usually names the
 * earlier book ("the sequel to Crier's War"), which is trusted only when the
 * author is the same too.
 */

interface OpenLibraryWork {
  series?: { series?: { key?: string } }[]
}

interface OpenLibrarySeeds {
  entries?: { title?: string }[]
}

/**
 * The titles of every book in the series a work belongs to, in series
 * order, or an empty list if Open Library knows of no series for it.
 */
export async function fetchSeriesBooks(workKey: string): Promise<string[]> {
  const workResponse = await fetch(`https://openlibrary.org${workKey}.json`)
  if (!workResponse.ok) return []
  const work = (await workResponse.json()) as OpenLibraryWork
  const seriesKey = work.series?.[0]?.series?.key
  if (seriesKey === undefined) return []
  const seedsResponse = await fetch(`https://openlibrary.org${seriesKey}/seeds.json`)
  if (!seedsResponse.ok) return []
  const seeds = (await seedsResponse.json()) as OpenLibrarySeeds
  return (seeds.entries ?? []).flatMap((entry) => entry.title ?? [])
}

interface OpenLibraryEditions {
  entries?: { series?: string[] }[]
}

/**
 * What the databases say about a book that might name its series: the
 * series notes on its editions (like "Three dark crowns -- [2]"), and its
 * blurbs and subtitles from Open Library and every Google Books copy. Any that can't be reached are
 * left out.
 */
export async function fetchSeriesClues(book: { workKey: string; title: string; author?: string }): Promise<string[]> {
  const editionSeries = async () => {
    const response = await fetch(`https://openlibrary.org${book.workKey}/editions.json?limit=50`)
    if (!response.ok) return []
    const editions = (await response.json()) as OpenLibraryEditions
    return (editions.entries ?? []).flatMap((edition) => edition.series ?? [])
  }
  const found = await Promise.allSettled([
    editionSeries(),
    openLibraryDescription(book.workKey).then((text) => (text ? [text] : [])),
    googleBooksTexts(book.title, book.author),
  ])
  return found.flatMap((each) => (each.status === 'fulfilled' ? each.value : []))
}

/** A book on Open Library found by its title (and author, if known): its work and author. */
export async function findBookWork(
  title: string,
  author?: string,
): Promise<{ workKey: string; author?: string } | undefined> {
  const url = new URL('https://openlibrary.org/search.json')
  url.searchParams.set('title', title)
  if (author !== undefined) url.searchParams.set('author', author)
  url.searchParams.set('fields', 'key,author_name')
  url.searchParams.set('limit', '1')
  const response = await fetch(url)
  if (!response.ok) return undefined
  const doc = ((await response.json()) as { docs?: { key?: string; author_name?: string[] }[] }).docs?.[0]
  return doc?.key === undefined ? undefined : { workKey: doc.key, author: doc.author_name?.[0] }
}

/** Authors already looked up by title, so a book is only asked about once. */
const authorsByTitle = new Map<string, Promise<string | undefined>>()

/** A book's author from Open Library, for books added before authors were saved. */
export function lookUpBookAuthor(title: string): Promise<string | undefined> {
  let author = authorsByTitle.get(title)
  if (author === undefined) {
    const url = new URL('https://openlibrary.org/search.json')
    url.searchParams.set('title', title)
    url.searchParams.set('fields', 'author_name')
    url.searchParams.set('limit', '1')
    author = fetch(url)
      .then(async (response) =>
        response.ok ? ((await response.json()) as { docs?: { author_name?: string[] }[] }).docs?.[0]?.author_name?.[0] : undefined,
      )
      .catch(() => undefined)
    authorsByTitle.set(title, author)
  }
  return author
}

/**
 * The series (or loose item) a book belongs with, when its clues name one on
 * the shelf and that one is by the same author, so "perfect for fans of Red
 * Queen" on someone else's book never counts. Undefined if it isn't sure.
 */
export async function seriesMatchFromClues(
  shelf: Shelf,
  adding: { title: string; author?: string },
  clues: string[],
  authorOf: (title: string) => Promise<string | undefined> = lookUpBookAuthor,
): Promise<{ targetId: string; name: string } | undefined> {
  if (adding.author === undefined) return undefined
  const byThisAuthor = async (candidate: SeriesCandidate) => {
    for (const entry of candidate.entries) {
      if (sameAuthor(entry.author ?? (await authorOf(entry.title)), adding.author)) return true
    }
    return false
  }
  for (const candidate of seriesNamedIn(shelf, adding.title, clues)) {
    if (await byThisAuthor(candidate)) return { targetId: candidate.targetId, name: candidate.name }
  }
  return undefined
}
