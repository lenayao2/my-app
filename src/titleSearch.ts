// Looks up titles in free public databases so adding an item can fill in its
// title, cover, and type:
// - anime and manga: AniList and Kitsu, asked at once, since AniList only
//   matches whole words ("frieren", not "fri") and Kitsu the start of words
// - books: Open Library
// - live action and games: Wikipedia, which matches the start of titles
//   (TVmaze's own search needs whole words), with show posters from TVmaze
//   and game covers from Steam (found through CheapShark) or, when Lena's
//   free RAWG key is in .env.local, RAWG for games Steam doesn't sell.
// Only RAWG needs a sign-up. Wikipedia doesn't share posters, so films come
// without covers.

import type { Shelf } from './library'

export type SearchSource = 'anime' | 'manga' | 'books' | 'liveAction' | 'games'

export interface TitleMatch {
  id: string
  title: string
  year?: number
  coverUrl: string
  /** Only set when the database says which of the shelf's types it is. */
  type?: string
  /** A book's Open Library work, like "/works/OL17356842W", to look up its series. */
  workKey?: string
  /** A book's first author, to find the right book elsewhere. */
  author?: string
}

/** The shelf types that turn on title search, and where each one searches. */
export const SEARCH_TYPES: Record<string, SearchSource> = {
  Anime: 'anime',
  Manga: 'manga',
  Book: 'books',
  Movie: 'liveAction',
  Show: 'liveAction',
  Drama: 'liveAction',
  Game: 'games',
  'Story game': 'games',
  'Visual novel': 'games',
  FPS: 'games',
  'Story / Visual novel': 'games',
  Gacha: 'games',
  'Open world': 'games',
  RPG: 'games',
}

/** Which database can find titles for this shelf, judged by the types it holds. */
export function searchSourceFor(shelf: Shelf): SearchSource | undefined {
  const type = Object.keys(SEARCH_TYPES).find((searchType) => shelf.types.includes(searchType))
  return type === undefined ? undefined : SEARCH_TYPES[type]
}

export const SOURCE_NAMES: Record<SearchSource, string> = {
  anime: 'AniList and Kitsu',
  manga: 'AniList and Kitsu',
  books: 'Open Library',
  liveAction: 'Wikipedia and TVmaze',
  games: 'Wikipedia',
}

const MATCH_LIMIT = 6

/** A match plus every name the database knows it by, to spot the same title from two sources. */
export interface Candidate extends TitleMatch {
  names: string[]
}

/** Lowercase letters and digits only, so "Journey's" and "Journey’s" compare equal. */
function normalizeName(name: string): string {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
}

/**
 * Puts the first list's matches first, then adds the second list's matches
 * that aren't already there, up to six in all. Only the second list is
 * checked against the first: two entries from one database that share a
 * name (a side story A and B, both "Epilogue") are different things. A
 * suggestion with no title is left out.
 */
export function mergeMatches(first: Candidate[], second: Candidate[]): TitleMatch[] {
  const inFirst = new Set(first.flatMap((candidate) => candidate.names.map(normalizeName)))
  const fromSecond = second.filter((candidate) => !candidate.names.some((name) => inFirst.has(normalizeName(name))))
  return [...first, ...fromSecond]
    .filter((candidate) => candidate.title.trim() !== '')
    .slice(0, MATCH_LIMIT)
    .map(({ names: _names, ...match }) => match)
}

/** A title's words: no accents or capitals, punctuation as spaces. */
const wordsOf = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== '')

/**
 * The name to show for something found: its main title, unless what was
 * typed matches one of its other names and not the main title, like
 * "Sadistic Beauty: Side Story A" (whose main title is "… Epilogue").
 * Each typed word only has to start a word, as the last one may be unfinished.
 */
export function nameMatching(typed: string, main: string, others: string[]): string {
  const typedWords = wordsOf(typed)
  const matches = (name: string) =>
    typedWords.every((word) => wordsOf(name).some((nameWord) => nameWord.startsWith(word)))
  if (matches(main)) return main
  return others.find(matches) ?? main
}

interface AniListMedia {
  id: number
  title: { english: string | null; romaji: string | null }
  synonyms?: string[] | null
  format: string | null
  countryOfOrigin: string | null
  startDate: { year: number | null }
  coverImage: { extraLarge: string | null; large: string | null }
}

const ANILIST_QUERY = `
query ($search: String, $type: MediaType, $format: MediaFormat, $perPage: Int) {
  Page(perPage: $perPage) {
    media(search: $search, type: $type, format: $format, sort: SEARCH_MATCH) {
      id
      title { english romaji }
      synonyms
      format
      countryOfOrigin
      startDate { year }
      coverImage { extraLarge large }
    }
  }
}`

/** Turns AniList's format and country into one of Lena's types, when it maps cleanly. */
export function aniListType(media: Pick<AniListMedia, 'format' | 'countryOfOrigin'>): string | undefined {
  switch (media.format) {
    case 'MOVIE':
      return 'Anime movie'
    case 'TV':
    case 'TV_SHORT':
    case 'ONA':
    case 'OVA':
    case 'SPECIAL':
      return 'Anime'
    case 'NOVEL':
      return 'Web novel'
    case 'MANGA':
    case 'ONE_SHOT':
      if (media.countryOfOrigin === 'KR') return 'Manhwa'
      if (media.countryOfOrigin === 'CN' || media.countryOfOrigin === 'TW') return 'Manhua'
      if (media.countryOfOrigin === 'JP' || media.countryOfOrigin === null) return 'Manga'
      // Comics from elsewhere (like English webtoons) are webcomics.
      return 'Webcomic'
    default:
      return undefined
  }
}

/**
 * Searches AniList, 18+ titles included (Lena's own library, her choice).
 * format narrows it, like to novels only on a book shelf.
 */
async function searchAniList(
  query: string,
  type: 'ANIME' | 'MANGA',
  signal: AbortSignal,
  format?: 'NOVEL',
): Promise<Candidate[]> {
  const response = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({
      query: ANILIST_QUERY,
      variables: { search: query, type, format, perPage: MATCH_LIMIT },
    }),
    signal,
  })
  if (!response.ok) throw new Error(`AniList answered ${response.status}`)
  const body = (await response.json()) as { data: { Page: { media: AniListMedia[] } } }
  return body.data.Page.media.map((media) => ({
    id: `anilist-${media.id}`,
    title: nameMatching(
      query,
      media.title.english ?? media.title.romaji ?? 'Untitled',
      [media.title.romaji, ...(media.synonyms ?? [])].filter((name): name is string => name !== null),
    ),
    year: media.startDate.year ?? undefined,
    coverUrl: media.coverImage.extraLarge ?? media.coverImage.large ?? '',
    type: aniListType(media),
    names: [media.title.english, media.title.romaji].filter((name) => name !== null),
  }))
  // The name shown also counts when Kitsu's copy is checked against it.
  .map((candidate) => ({ ...candidate, names: [candidate.title, ...candidate.names] }))
}

interface KitsuEntry {
  id: string
  attributes: {
    canonicalTitle: string
    titles: Record<string, string | null | undefined>
    subtype: string | null
    startDate: string | null
    posterImage: { large?: string; original?: string } | null
  }
}

/** Turns Kitsu's subtype into one of Lena's types, when it maps cleanly. */
export function kitsuType(subtype: string | null): string | undefined {
  switch (subtype) {
    case 'movie':
      return 'Anime movie'
    case 'TV':
    case 'ONA':
    case 'OVA':
    case 'special':
      return 'Anime'
    case 'manga':
    case 'oneshot':
      return 'Manga'
    case 'manhwa':
      return 'Manhwa'
    case 'manhua':
      return 'Manhua'
    case 'oel':
      // "Original English-language" comics, like English webtoons.
      return 'Webcomic'
    default:
      return undefined
  }
}

async function searchKitsu(
  query: string,
  kind: 'anime' | 'manga',
  signal: AbortSignal,
): Promise<Candidate[]> {
  const url = new URL(`https://kitsu.io/api/edge/${kind}`)
  url.searchParams.set('filter[text]', query)
  url.searchParams.set('page[limit]', String(MATCH_LIMIT))
  const response = await fetch(url, { headers: { Accept: 'application/vnd.api+json' }, signal })
  if (!response.ok) throw new Error(`Kitsu answered ${response.status}`)
  const body = (await response.json()) as { data: KitsuEntry[] }
  return body.data.map(({ id, attributes }) => {
    const year = Number.parseInt(attributes.startDate ?? '', 10)
    return {
      id: `kitsu-${kind}-${id}`,
      title: attributes.titles.en ?? attributes.canonicalTitle,
      year: Number.isNaN(year) ? undefined : year,
      coverUrl: attributes.posterImage?.large ?? attributes.posterImage?.original ?? '',
      type: kitsuType(attributes.subtype),
      names: [attributes.canonicalTitle, ...Object.values(attributes.titles)].filter(
        (name): name is string => typeof name === 'string',
      ),
    }
  })
}

/**
 * Asks AniList and Kitsu at the same time. AniList's matches go first, as
 * they're usually the most accurate once a whole word is typed; Kitsu's fill
 * in the rest, which covers words still being typed. Fails only if both do.
 */
async function searchAnimeOrManga(
  query: string,
  kind: 'anime' | 'manga',
  signal: AbortSignal,
): Promise<TitleMatch[]> {
  const [aniList, kitsu] = await Promise.allSettled([
    searchAniList(query, kind === 'anime' ? 'ANIME' : 'MANGA', signal),
    searchKitsu(query, kind, signal),
  ])
  if (aniList.status === 'rejected' && kitsu.status === 'rejected') throw aniList.reason
  return mergeMatches(
    aniList.status === 'fulfilled' ? aniList.value : [],
    kitsu.status === 'fulfilled' ? kitsu.value : [],
  )
}

interface OpenLibraryDoc {
  key: string
  title: string
  first_publish_year?: number
  cover_i?: number
  author_name?: string[]
}

/**
 * Searches published books and AniList's novels at the same time, taking
 * turns: many web novels (and light novels) were never published as books
 * the book databases know. Fails only if both do.
 */
async function searchBooks(query: string, signal: AbortSignal): Promise<TitleMatch[]> {
  const [books, novels] = await Promise.allSettled([
    searchOpenLibrary(query, signal),
    searchAniList(query, 'MANGA', signal, 'NOVEL'),
  ])
  if (books.status === 'rejected' && novels.status === 'rejected') throw books.reason
  return takeTurns(
    books.status === 'fulfilled' ? books.value.map((match) => ({ ...match, names: [match.title] })) : [],
    novels.status === 'fulfilled' ? novels.value : [],
  )
}

async function searchOpenLibrary(query: string, signal: AbortSignal): Promise<TitleMatch[]> {
  const url = new URL('https://openlibrary.org/search.json')
  url.searchParams.set('q', query)
  url.searchParams.set('limit', String(MATCH_LIMIT))
  url.searchParams.set('fields', 'key,title,first_publish_year,cover_i,author_name')
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Open Library answered ${response.status}`)
  const body = (await response.json()) as { docs: OpenLibraryDoc[] }
  return body.docs.map((doc) => ({
    id: `openlibrary-${doc.key}`,
    title: doc.title,
    year: doc.first_publish_year,
    coverUrl:
      doc.cover_i === undefined ? '' : `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`,
    type: 'Book',
    workKey: doc.key,
    author: doc.author_name?.[0],
  }))
}

interface WikipediaPage {
  pageid: number
  /** Its place in Wikipedia's results, starting from 1. */
  index: number
  title: string
  /** Wikipedia's one-line summary, e.g. "2017 video game" or "Film by Denis Villeneuve". */
  description?: string
}

/** The kind of Wikipedia page (by its info box) that each search wants. */
type InfoBox = 'Infobox television' | 'Infobox film' | 'Infobox video game'

/**
 * Wikipedia search text for titles starting with what was typed (each word
 * in the title, the last one still being typed), among pages with an info
 * box for a show, film, or game.
 */
export function wikipediaSearchText(query: string, infoBox: InfoBox): string {
  const words = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((word) => word !== '')
  const inTitle = words.map((word, index) =>
    index === words.length - 1 ? `intitle:${word}*` : `intitle:${word}`,
  )
  return [...inTitle, `hastemplate:"${infoBox}"`].join(' ')
}

/**
 * Turns Wikipedia's pages into matches, in Wikipedia's order, tidying
 * "Dune (2021 film)" to "Dune" and taking the year from the title or summary.
 */
export function wikipediaMatches(pages: Record<string, WikipediaPage>, type: string): Candidate[] {
  return Object.values(pages)
    .sort((first, second) => first.index - second.index)
    .map((page) => {
      const title = page.title.replace(/\s*\([^)]*\)$/, '')
      const year = /\b(1[89]\d{2}|20\d{2})\b/.exec(`${page.title} ${page.description ?? ''}`)
      return {
        id: `wikipedia-${page.pageid}`,
        title,
        ...(year === null ? {} : { year: Number(year[1]) }),
        coverUrl: '',
        type,
        names: [title],
      }
    })
}

/** Puts titles that start with what was typed first, keeping the order otherwise. */
export function startsWithFirst(matches: Candidate[], query: string): Candidate[] {
  const typed = normalizeName(query)
  const startsWith = (match: Candidate) => normalizeName(match.title).startsWith(typed)
  return [...matches.filter(startsWith), ...matches.filter((match) => !startsWith(match))]
}

/** How many Wikipedia results to look through, so the best starting matches can rise to the top. */
const WIKIPEDIA_LIMIT = 20

/** Finds shows, films, or games on Wikipedia whose titles start with the query. */
async function searchWikipedia(
  query: string,
  infoBox: InfoBox,
  type: string,
  signal: AbortSignal,
): Promise<Candidate[]> {
  const url = new URL('https://en.wikipedia.org/w/api.php')
  for (const [key, value] of Object.entries({
    action: 'query',
    generator: 'search',
    gsrsearch: wikipediaSearchText(query, infoBox),
    gsrlimit: String(WIKIPEDIA_LIMIT),
    prop: 'description',
    format: 'json',
    origin: '*',
  })) {
    url.searchParams.set(key, value)
  }
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Wikipedia answered ${response.status}`)
  const body = (await response.json()) as { query?: { pages?: Record<string, WikipediaPage> } }
  return startsWithFirst(wikipediaMatches(body.query?.pages ?? {}, type), query).slice(
    0,
    MATCH_LIMIT,
  )
}

/** What TVmaze knows about one show. */
interface TvmazeShow {
  premiered: string | null
  image: { original?: string | null; medium?: string | null } | null
}

/** Adds a show's poster, and the year it started, from TVmaze. */
export function withTvmazeDetails(show: Candidate, details: TvmazeShow | undefined): Candidate {
  if (details === undefined) return show
  const year = Number.parseInt(details.premiered ?? '', 10)
  return {
    ...show,
    ...(Number.isNaN(year) ? {} : { year }),
    coverUrl: details.image?.original ?? details.image?.medium ?? show.coverUrl,
  }
}

/** How many shows or games get a poster or cover looked up, to keep each search quick. */
const POSTER_LOOKUPS = 3

/** Asks TVmaze for the one show with this name; undefined if it doesn't know it. */
async function tvmazeShow(title: string, signal: AbortSignal): Promise<TvmazeShow | undefined> {
  const url = new URL('https://api.tvmaze.com/singlesearch/shows')
  url.searchParams.set('q', title)
  const response = await fetch(url, { signal })
  return response.ok ? ((await response.json()) as TvmazeShow) : undefined
}

/** Finds shows on Wikipedia, then adds posters from TVmaze for the first few. */
async function searchShows(query: string, signal: AbortSignal): Promise<Candidate[]> {
  const shows = await searchWikipedia(query, 'Infobox television', 'Show', signal)
  return Promise.all(
    shows.map(async (show, index) => {
      if (index >= POSTER_LOOKUPS) return show
      try {
        return withTvmazeDetails(show, await tvmazeShow(show.title, signal))
      } catch {
        // No poster is fine; the show is still worth suggesting.
        return show
      }
    }),
  )
}

/** A game as CheapShark (a game price site) lists it, with its Steam page if it has one. */
interface CheapSharkGame {
  external: string
  steamAppID: string | null
}

/** The Steam cover for the game with this exact name, or '' if it isn't on Steam. */
export function steamCoverFor(games: CheapSharkGame[], title: string): string {
  const wanted = normalizeName(title)
  const game = games.find(
    (candidate) => candidate.steamAppID !== null && normalizeName(candidate.external) === wanted,
  )
  return game === undefined
    ? ''
    : `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.steamAppID}/library_600x900.jpg`
}

/** Looks up a game's Steam cover through CheapShark. */
async function steamCover(title: string, signal: AbortSignal): Promise<string> {
  const url = new URL('https://www.cheapshark.com/api/1.0/games')
  url.searchParams.set('title', title)
  url.searchParams.set('limit', '10')
  const response = await fetch(url, { signal })
  return response.ok ? steamCoverFor((await response.json()) as CheapSharkGame[], title) : ''
}

/** A game as RAWG (a big game database) lists it. */
interface RawgGame {
  name: string
  /** Wide artwork for the game, cropped to fit a cover. */
  background_image: string | null
}

/**
 * The RAWG picture for the game with this name, or '' if RAWG has none. A
 * longer RAWG name ending with it counts too, like "Shin Megami Tensei:
 * Persona 3" for "Persona 3" (but not "Persona 3 Reload").
 */
export function rawgPictureFor(games: RawgGame[], title: string): string {
  const wanted = normalizeName(title)
  const exact = games.find((game) => normalizeName(game.name) === wanted)
  const longer = games.find((game) => normalizeName(game.name).endsWith(wanted))
  return (exact ?? longer)?.background_image ?? ''
}

/**
 * Lena's RAWG key, kept in .env.local, which never goes to GitHub. Without
 * one (as in a fresh copy of the project), RAWG is simply skipped.
 */
function rawgKey(): string {
  return import.meta.env.VITE_RAWG_KEY ?? ''
}

/** Games RAWG finds for what was typed; none if there's no key or RAWG can't be reached. */
async function rawgGames(query: string, signal: AbortSignal): Promise<RawgGame[]> {
  const key = rawgKey()
  if (key === '') return []
  const url = new URL('https://api.rawg.io/api/games')
  url.searchParams.set('key', key)
  url.searchParams.set('search', query)
  url.searchParams.set('page_size', '20')
  try {
    const response = await fetch(url, { signal })
    return response.ok ? ((await response.json()) as { results: RawgGame[] }).results : []
  } catch {
    return []
  }
}

/**
 * Finds games on Wikipedia, then gives them pictures: Steam's tall covers
 * for the first few where Steam sells them, and RAWG's artwork for the rest
 * (gacha, console, and mobile games Steam doesn't have).
 */
async function searchGames(query: string, signal: AbortSignal): Promise<TitleMatch[]> {
  const [games, fromRawg] = await Promise.all([
    searchWikipedia(query, 'Infobox video game', 'Game', signal),
    rawgGames(query, signal),
  ])
  const withCovers = await Promise.all(
    games.map(async (game, index) => {
      let coverUrl = ''
      if (index < POSTER_LOOKUPS) {
        try {
          coverUrl = await steamCover(game.title, signal)
        } catch {
          // No Steam cover; RAWG may still have a picture.
        }
      }
      coverUrl ||= rawgPictureFor(fromRawg, game.title)
      // Still nothing: RAWG's search for the whole typed word can miss it, so ask for this title.
      if (!coverUrl) coverUrl = rawgPictureFor(await rawgGames(game.title, signal), game.title)
      return { ...game, coverUrl }
    }),
  )
  return takeTurns(withCovers, [])
}

/** Takes turns from each list, up to six, so neither crowds out the other. */
function takeTurns(first: Candidate[], second: Candidate[]): TitleMatch[] {
  const turns: TitleMatch[] = []
  for (let index = 0; turns.length < MATCH_LIMIT && index < MATCH_LIMIT; index++) {
    for (const candidate of [first[index], second[index]]) {
      if (candidate === undefined || candidate.title.trim() === '' || turns.length === MATCH_LIMIT) continue
      const { names: _names, ...match } = candidate
      turns.push(match)
    }
  }
  return turns
}

/**
 * Searches shows and films at the same time, taking turns between them.
 * Shows and films can share a name (a series and a film both called
 * Severance), so both are kept. Fails only if both do.
 */
async function searchLiveAction(query: string, signal: AbortSignal): Promise<TitleMatch[]> {
  const [shows, films] = await Promise.allSettled([
    searchShows(query, signal),
    searchWikipedia(query, 'Infobox film', 'Movie', signal),
  ])
  if (shows.status === 'rejected' && films.status === 'rejected') throw shows.reason
  return takeTurns(
    shows.status === 'fulfilled' ? shows.value : [],
    films.status === 'fulfilled' ? films.value : [],
  )
}

/** Finds up to six titles matching the query. Throws if the database can't be reached. */
export function searchTitles(
  source: SearchSource,
  query: string,
  signal: AbortSignal,
): Promise<TitleMatch[]> {
  switch (source) {
    case 'anime':
    case 'manga':
      return searchAnimeOrManga(query, source, signal)
    case 'books':
      return searchBooks(query, signal)
    case 'liveAction':
      return searchLiveAction(query, signal)
    case 'games':
      return searchGames(query, signal)
  }
}
