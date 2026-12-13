import { seriesTitledAny, titleWords, type Shelf } from './library'
import type { TitleMatch } from './titleSearch'

/*
 * Which series an anime, manga or web novel belongs with, on its own shelf
 * and on other shelves (its manga, its anime, its novel), found through its
 * franchise on AniList: every entry linked to it by sequel, prequel, side
 * story, adaptation and so on, a few links out. A spin-off counts as part of
 * the franchise, but isn't followed any further, since crossover spin-offs
 * (Type-Moon Gakuen) would lead on into other franchises (Tsukihime). Links
 * that only share characters aren't followed at all.
 */

const ANILIST = 'https://graphql.anilist.co'
const LINKS_NOT_FOLLOWED = new Set(['CHARACTER', 'OTHER'])
/** How many links out to look; Season 3 → Season 2 → Season 1 is two. */
const MOST_STEPS = 6
/** A ceiling for huge franchises, so a lookup stays a handful of requests. */
const MOST_ENTRIES = 200

interface AniListNode {
  id: number
  title: { english: string | null; romaji: string | null }
  synonyms?: string[] | null
}

interface AniListEntry extends AniListNode {
  relations: { edges: { relationType: string; node: AniListNode }[] }
}

const NODE_FIELDS = 'id title { english romaji } synonyms'
const RELATIONS_QUERY = `query ($ids: [Int]) {
  Page(perPage: 50) {
    media(id_in: $ids) { ${NODE_FIELDS} relations { edges { relationType node { ${NODE_FIELDS} } } } }
  }
}`
const FIND_QUERY = 'query ($search: String, $type: MediaType) { Media(search: $search, type: $type) { id } }'
const FIND_NOVEL_QUERY = `query ($search: String, $type: MediaType) {
  Page(perPage: 10) { media(search: $search, type: $type) { ${NODE_FIELDS} format } }
}`

/** What AniList is asked about: an anime, a manga, or a novel picked from book databases. */
export type FranchiseKind = 'anime' | 'manga' | 'novel'

/** Something on another shelf in the same franchise. */
export interface StoryElsewhere {
  targetId: string
  name: string
  /** The shelf it's on. */
  shelfName: string
}

/** The longest AniList is waited for when it asks the app to slow down. */
const LONGEST_WAIT_SECONDS = 60
/**
 * How long to wait before asking again after a request fails outright. When
 * AniList says "slow down", its answer lacks the header that lets a web page
 * read it, so the browser only reports a failed request.
 */
const WAITS_AFTER_FAILURE_MS = [60_000, 60_000]

/** How many questions may go to AniList at once before the rest are spaced out. */
const BURST = 5
/** AniList's questions a minute until it says otherwise (30 while it's busy; 90 normally). */
const ASSUMED_PER_MINUTE = 30

/**
 * When AniList may next be asked, and how waiting is done (tests swap in a
 * clock that only records waits). AniList allows so many questions a minute,
 * and also turns away bursts, so after the first few, questions are spaced
 * out evenly at its pace: a bucket of `BURST` that refills at that pace.
 */
export const aniListPacing = {
  wait: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  /** No question before this, after AniList's minute was used up or it turned one away. */
  nextAllowedAt: 0,
  perMinute: ASSUMED_PER_MINUTE,
  tokens: BURST,
  refilledAt: 0,
  /** When AniList started counting this minute's questions (0 if not known). */
  minuteStartedAt: 0,
}

/** Starts pacing afresh, as when the app opens. */
export function resetAniListPacing() {
  Object.assign(aniListPacing, {
    nextAllowedAt: 0,
    perMinute: ASSUMED_PER_MINUTE,
    tokens: BURST,
    refilledAt: aniListPacing.now(),
    minuteStartedAt: 0,
  })
}
resetAniListPacing()

/** Waits until a question may go to AniList, then takes its turn. */
async function waitForTurn() {
  await pause(aniListPacing.nextAllowedAt - aniListPacing.now())
  const msPerQuestion = 60_000 / aniListPacing.perMinute
  const refill = () => {
    const now = aniListPacing.now()
    aniListPacing.tokens = Math.min(BURST, aniListPacing.tokens + (now - aniListPacing.refilledAt) / msPerQuestion)
    aniListPacing.refilledAt = now
  }
  refill()
  if (aniListPacing.tokens < 1) {
    await pause((1 - aniListPacing.tokens) * msPerQuestion)
    refill()
  }
  aniListPacing.tokens -= 1
}

const waitWatchers = new Set<(waiting: boolean) => void>()

/** Tells a watcher when asking AniList is paused, and when it carries on. Returns a way to stop. */
export function watchAniListWaits(watcher: (waiting: boolean) => void): () => void {
  waitWatchers.add(watcher)
  return () => waitWatchers.delete(watcher)
}

/** Pauses shorter than this (the usual spacing between questions) aren't worth mentioning. */
const NOTICEABLE_PAUSE_MS = 5000

async function pause(ms: number) {
  if (ms <= 0) return
  const noticeable = ms >= NOTICEABLE_PAUSE_MS
  if (noticeable) waitWatchers.forEach((watcher) => watcher(true))
  try {
    await aniListPacing.wait(ms)
  } finally {
    if (noticeable) waitWatchers.forEach((watcher) => watcher(false))
  }
}

/**
 * Notes from an answer when AniList's minute is used up, so the next question
 * waits for it to reset. AniList counts a minute from its first question and
 * then gives them all back at once, so a nearly full count marks a new minute.
 */
function notePace(response: Response) {
  const perMinute = Number(response.headers.get('X-RateLimit-Limit') ?? Number.NaN)
  if (perMinute > 0) aniListPacing.perMinute = perMinute
  const remaining = Number(response.headers.get('X-RateLimit-Remaining') ?? Number.NaN)
  if (remaining >= aniListPacing.perMinute - 2) aniListPacing.minuteStartedAt = aniListPacing.now()
  if (!(remaining <= 1)) return
  const resetSeconds = Number(response.headers.get('X-RateLimit-Reset') ?? Number.NaN)
  const minuteOver = aniListPacing.minuteStartedAt > 0 ? aniListPacing.minuteStartedAt + 61_000 : 0
  aniListPacing.nextAllowedAt =
    resetSeconds > 0
      ? resetSeconds * 1000 + 500
      : minuteOver > aniListPacing.now()
        ? minuteOver
        : aniListPacing.now() + LONGEST_WAIT_SECONDS * 1000
}

/**
 * Asks AniList a question, pacing questions so its limit isn't hit. If it
 * still says "slow down" (or the request fails, which is how a "slow down"
 * looks from a web page), waits and asks again, a couple of times at most.
 */
async function askAniList<T>(query: string, variables: object): Promise<T> {
  for (let attempt = 0; ; attempt += 1) {
    await waitForTurn()
    let response: Response
    try {
      response = await fetch(ANILIST, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
      })
    } catch (error) {
      if (attempt >= WAITS_AFTER_FAILURE_MS.length) throw error
      // Everything waits, not just this question: AniList is turning the app away.
      aniListPacing.nextAllowedAt = aniListPacing.now() + WAITS_AFTER_FAILURE_MS[attempt]
      continue
    }
    notePace(response)
    if (response.ok) return ((await response.json()) as { data: T }).data
    const waitSeconds = Number(response.headers.get('Retry-After'))
    const canWait = response.status === 429 && response.headers.has('Retry-After') && waitSeconds <= LONGEST_WAIT_SECONDS
    if (!canWait || attempt >= 2) throw new Error(`AniList answered ${response.status}`)
    await pause(waitSeconds * 1000)
  }
}

const namesOf = (node: AniListNode) =>
  [node.title.english, node.title.romaji, ...(node.synonyms ?? [])].filter(
    (name): name is string => typeof name === 'string' && name !== '',
  )

/**
 * A book's title as AniList names the novel: without the volume number or
 * edition book databases add ("… Princess 1", "… Light Novel 01 HARDCOVER",
 * "…, Vol. 2", "… (1)"). A number that's part of the title (Catch-22) stays.
 */
export function novelTitle(title: string): string {
  const cleaned = title
    .replace(/\s+(hardcover|paperback)$/i, '')
    .replace(/(\s*,)?\s+(light novel|novel|vol(ume)?\.?)?\s*\(?\d+\)?$/i, '')
    .trim()
  return cleaned === '' ? title : cleaned
}

/** Titles as plain words, without a leading "The", which AniList often leaves off. */
const novelWords = (title: string) => titleWords(title).replace(/^the /, '')

/**
 * The AniList entry of a picked suggestion; one from Kitsu is looked up by its
 * title. A book is only taken to be a novel AniList knows if a title matches
 * exactly, so an ordinary book doesn't pick up some manga's franchise.
 */
async function aniListIdOf(match: Pick<TitleMatch, 'id' | 'title'>, kind: FranchiseKind): Promise<number | undefined> {
  if (match.id.startsWith('anilist-')) return Number(match.id.slice('anilist-'.length))
  if (kind === 'novel') {
    // AniList often has a Chinese web novel only as its manhua, under the novel's
    // title; that leads into the franchise just as well.
    const title = novelTitle(match.title)
    const found = await askAniList<{ Page: { media: NovelCandidate[] } }>(FIND_NOVEL_QUERY, { search: title, type: 'MANGA' })
    return novelAmong(found.Page.media, title)
  }
  const found = await askAniList<{ Media: { id: number } | null }>(FIND_QUERY, {
    search: match.title,
    type: kind === 'anime' ? 'ANIME' : 'MANGA',
  })
  return found.Media?.id
}

type NovelCandidate = AniListNode & { format: string | null }

/** The entry for a novel among search results: the same title, its novel entry if there is one. */
function novelAmong(candidates: NovelCandidate[], title: string): number | undefined {
  const sameTitle = candidates.filter((entry) => namesOf(entry).some((name) => novelWords(name) === novelWords(title)))
  return (sameTitle.find((entry) => entry.format === 'NOVEL') ?? sameTitle[0])?.id
}

/** How many titles one question looks up; a novel's search brings back more, so fewer of those. */
const TITLES_PER_QUESTION = { anime: 10, manga: 10, novel: 5 }

/**
 * The AniList entries of several titles, asking about many in one question.
 * Each title maps to its entry's id, or null if AniList has never heard of it.
 * Throws if AniList can't be asked.
 */
export async function findAniListIds(titles: string[], kind: FranchiseKind): Promise<Map<string, number | null>> {
  const ids = new Map<string, number | null>()
  const perQuestion = TITLES_PER_QUESTION[kind]
  for (let start = 0; start < titles.length; start += perQuestion) {
    const batch = titles.slice(start, start + perQuestion)
    const searches = batch.map((title) => (kind === 'novel' ? novelTitle(title) : title))
    const fields = kind === 'novel' ? `${NODE_FIELDS} format` : 'id'
    const type = kind === 'anime' ? 'ANIME' : 'MANGA'
    const perPage = kind === 'novel' ? 10 : 1
    const query = `query (${batch.map((_, index) => `$s${index}: String`).join(', ')}) {
      ${batch.map((_, index) => `t${index}: Page(perPage: ${perPage}) { media(search: $s${index}, type: ${type}) { ${fields} } }`).join('\n')}
    }`
    const variables = Object.fromEntries(searches.map((search, index) => [`s${index}`, search]))
    const found = await askAniList<Record<string, { media: NovelCandidate[] } | null>>(query, variables)
    batch.forEach((title, index) => {
      const answer = found[`t${index}`]
      // An answer missing a part isn't "never heard of it": the items are then looked up one by one.
      if (answer === undefined) throw new Error('AniList left out part of its answer')
      const media = answer?.media ?? []
      const id = kind === 'novel' ? novelAmong(media, searches[index]) : media[0]?.id
      ids.set(title, id ?? null)
    })
  }
  return ids
}

/**
 * AniList entries already asked about, with their links, so a franchise is
 * walked once: the next entry in it needs no more questions.
 */
const knownEntries = new Map<number, AniListEntry>()

/** Forgets the entries already asked about (tests use fresh ones). */
export function forgetAniListEntries() {
  knownEntries.clear()
}

/** What a franchise lookup found; `failed` if AniList couldn't be asked everything. */
export interface FranchiseFound {
  /** The picked title's own AniList entry, once found. */
  aniListId?: number
  here?: { targetId: string; name: string }
  elsewhere?: StoryElsewhere
  failed?: true
}

/**
 * What a picked title belongs with through its franchise: a series (or loose
 * item) on its own shelf, and one on another shelf. Either may be missing,
 * as both are when AniList can't be asked. Stops once both are found, to ask
 * AniList as little as possible.
 */
export async function findFranchise(
  places: { here?: Shelf; elsewhere: Shelf[] },
  match: Pick<TitleMatch, 'id' | 'title'>,
  kind: FranchiseKind,
): Promise<FranchiseFound> {
  const result: FranchiseFound = {}
  const lookingHere = places.here !== undefined
  const done = () => (!lookingHere || result.here !== undefined) && (places.elsewhere.length === 0 || result.elsewhere !== undefined)
  try {
    const startId = await aniListIdOf(match, kind)
    if (startId === undefined) return result
    result.aniListId = startId
    const visited = new Set([startId])
    let frontier = [startId]
    for (let step = 0; step < MOST_STEPS && frontier.length > 0 && !done(); step += 1) {
      const names: string[] = []
      const next: number[] = []
      const unknown = frontier.filter((id) => !knownEntries.has(id))
      for (let start = 0; start < unknown.length; start += 50) {
        const page = await askAniList<{ Page: { media: AniListEntry[] } }>(RELATIONS_QUERY, {
          ids: unknown.slice(start, start + 50),
        })
        page.Page.media.forEach((entry) => knownEntries.set(entry.id, entry))
      }
      for (const entry of frontier.flatMap((id) => knownEntries.get(id) ?? [])) {
        // The picked entry's own other names are the same show, not its series. A
        // novel's entry may be its manhua, though, which on another shelf counts.
        if (entry.id !== startId || kind === 'novel') names.push(...namesOf(entry))
        for (const { relationType, node } of entry.relations.edges) {
          if (LINKS_NOT_FOLLOWED.has(relationType) || visited.has(node.id)) continue
          if (visited.size >= MOST_ENTRIES) break
          visited.add(node.id)
          if (relationType === 'SPIN_OFF') names.push(...namesOf(node))
          else next.push(node.id)
        }
      }
      if (places.here !== undefined) result.here ??= seriesTitledAny(places.here, match.title, names)
      if (result.elsewhere === undefined) {
        for (const shelf of places.elsewhere) {
          // On another shelf the same title counts: the manga "Chainsaw Man" for the anime.
          const found = seriesTitledAny(shelf, undefined, names)
          if (found !== undefined) {
            result.elsewhere = { ...found, shelfName: shelf.name }
            break
          }
        }
      }
      frontier = next
    }
    return result
  } catch {
    // Offline, or AniList still saying "slow down": whatever was found so far.
    return { ...result, failed: true }
  }
}
