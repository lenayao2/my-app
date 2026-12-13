import type { ItemSummary } from './library'
import { searchTitles, type SearchSource, type TitleMatch } from './titleSearch'

/*
 * A few sentences on what a title is about, from the database it was found
 * in: AniList or Kitsu (anime, manga), Open Library (books), or Wikipedia
 * (shows, films, games). Each suggestion's id says where it came from. For a
 * book Open Library says nothing about, Google Books' blurb is used, if
 * there's a key for it.
 */

const MOST_SENTENCES = 3
const MOST_CHARACTERS = 400

/** A database's description as a few plain sentences: no markup, no "(Source: …)" notes. */
export function shortSummary(raw: string): string {
  const plain = raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\((Source|Written by)[^)]*\)|\[(Source|Written by)[^\]]*\]/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
  const sentences = plain.split(/(?<=[.!?])\s+/).slice(0, MOST_SENTENCES).join(' ')
  return sentences.length <= MOST_CHARACTERS
    ? sentences
    : `${sentences.slice(0, MOST_CHARACTERS - 1).replace(/\s+\S*$/, '')}…`
}

async function readJson<T>(request: Promise<Response>): Promise<T | undefined> {
  const response = await request
  return response.ok ? ((await response.json()) as T) : undefined
}

async function aniListDescription(id: string): Promise<string | undefined> {
  const body = await readJson<{ data?: { Media?: { description?: string | null } } }>(
    fetch('https://graphql.anilist.co', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        query: 'query ($id: Int) { Media(id: $id) { description(asHtml: false) } }',
        variables: { id: Number(id) },
      }),
    }),
  )
  return body?.data?.Media?.description ?? undefined
}

async function kitsuSynopsis(kind: string, id: string): Promise<string | undefined> {
  const body = await readJson<{ data?: { attributes?: { synopsis?: string | null } } }>(
    fetch(`https://kitsu.io/api/edge/${kind}/${id}`, {
      headers: { Accept: 'application/vnd.api+json' },
    }),
  )
  return body?.data?.attributes?.synopsis ?? undefined
}

export async function openLibraryDescription(workKey: string): Promise<string | undefined> {
  const body = await readJson<{ description?: string | { value?: string } }>(
    fetch(`https://openlibrary.org${workKey}.json`),
  )
  const description = body?.description
  return typeof description === 'string' ? description : description?.value
}

async function wikipediaOpening(pageId: string): Promise<string | undefined> {
  const url = new URL('https://en.wikipedia.org/w/api.php')
  url.search = new URLSearchParams({
    action: 'query',
    prop: 'extracts',
    exintro: '1',
    explaintext: '1',
    exsentences: String(MOST_SENTENCES),
    pageids: pageId,
    format: 'json',
    origin: '*',
  }).toString()
  const body = await readJson<{ query?: { pages?: Record<string, { extract?: string }> } }>(
    fetch(url),
  )
  return Object.values(body?.query?.pages ?? {})[0]?.extract
}

/**
 * Lena's Google Books key, kept in .env.local, which never goes to GitHub.
 * Without one (as in a fresh copy of the project), Google Books is skipped.
 */
function googleBooksKey(): string {
  return import.meta.env.VITE_GOOGLE_BOOKS_KEY ?? ''
}

/** Plain words for comparing titles: "Five Dark Fates!" and "five dark fates" match. */
const plainTitle = (title: string) =>
  title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

interface GoogleBooksVolume {
  title?: string
  subtitle?: string
  description?: string
}

/** Google Books' copies of a book, only those whose title matches (so a wrong book is never used). */
async function googleBooksCopies(title: string, author?: string): Promise<GoogleBooksVolume[]> {
  const key = googleBooksKey()
  if (key === '') return []
  const url = new URL('https://www.googleapis.com/books/v1/volumes')
  url.searchParams.set('q', `intitle:"${title}"${author ? ` inauthor:"${author}"` : ''}`)
  url.searchParams.set('printType', 'books')
  url.searchParams.set('maxResults', '5')
  url.searchParams.set('key', key)
  const body = await readJson<{ items?: { volumeInfo?: GoogleBooksVolume }[] }>(fetch(url))
  const wanted = plainTitle(title)
  return (body?.items ?? []).flatMap(({ volumeInfo }) =>
    volumeInfo !== undefined && plainTitle(volumeInfo.title ?? '') === wanted ? [volumeInfo] : [],
  )
}

/** Google Books' blurb for a book: the first of its copies that has one. */
async function googleBooksDescription(title: string, author?: string): Promise<string | undefined> {
  return (await googleBooksCopies(title, author)).find((copy) => copy.description !== undefined)?.description
}

/**
 * Every subtitle and blurb Google Books has for a book, across all its
 * copies, since often only one says "Girls of Paper and Fire Series, Book 2".
 */
export async function googleBooksTexts(title: string, author?: string): Promise<string[]> {
  return (await googleBooksCopies(title, author)).flatMap((copy) =>
    [copy.subtitle, copy.description].filter((text): text is string => text !== undefined && text !== ''),
  )
}

/** What a picked suggestion is about, or undefined if its database (and any backup) has nothing. */
export async function fetchSummary(
  match: Pick<TitleMatch, 'id' | 'title' | 'author'>,
): Promise<ItemSummary | undefined> {
  const [from, ...rest] = match.id.split('-')
  const id = rest.join('-')
  let raw: string | undefined
  let source: string
  switch (from) {
    case 'anilist':
      raw = await aniListDescription(id)
      source = 'AniList'
      break
    case 'kitsu': {
      const [kind, kitsuId] = rest
      raw = await kitsuSynopsis(kind, kitsuId)
      source = 'Kitsu'
      break
    }
    case 'openlibrary':
      raw = await openLibraryDescription(id)
      source = 'Open Library'
      if (raw === undefined || raw.trim() === '') {
        raw = await googleBooksDescription(match.title, match.author)
        source = 'Google Books'
      }
      break
    case 'wikipedia':
      raw = await wikipediaOpening(id)
      source = 'Wikipedia'
      break
    default:
      return undefined
  }
  const text = raw === undefined ? '' : shortSummary(raw)
  return text === '' ? undefined : { text, source }
}

/**
 * What an item added without a picked suggestion is about: searches its
 * title in the shelf's database and uses the closest match.
 */
export async function lookUpSummary(
  source: SearchSource,
  title: string,
): Promise<ItemSummary | undefined> {
  const matches = await searchTitles(source, title, new AbortController().signal)
  const wanted = title.trim().toLowerCase()
  const best = matches.find((match) => match.title.toLowerCase() === wanted) ?? matches[0]
  return best === undefined ? undefined : fetchSummary(best)
}
