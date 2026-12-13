import { afterEach, describe, expect, it, vi } from 'vitest'
import { aniListPacing, findAniListIds, findFranchise, forgetAniListEntries, novelTitle, resetAniListPacing } from './franchise'
import type { Shelf } from './library'
import type { TitleMatch } from './titleSearch'

/** What a picked anime belongs with on its own shelf. */
const findFranchiseSeries = async (shelf: Shelf, match: Pick<TitleMatch, 'id' | 'title'>, kind: 'anime' | 'manga') =>
  (await findFranchise({ here: shelf, elsewhere: [] }, match, kind)).here

type Link = [relationType: string, to: number]
interface FakeEntry {
  english?: string
  romaji: string
  synonyms?: string[]
  links: Link[]
}

/**
 * A fake AniList with a few small franchises, linked the way AniList links
 * them: by sequel, prequel, spin-off and so on.
 */
const ENTRIES: Record<number, FakeEntry> = {
  1: { english: 'Boruto: Naruto Next Generations', romaji: 'BORUTO', links: [['PARENT', 2], ['SIDE_STORY', 3]] },
  2: { romaji: 'NARUTO', links: [['SEQUEL', 4], ['CHARACTER', 99]] },
  3: { romaji: 'Boruto: Naruto the Movie', links: [['PARENT', 1]] },
  4: { english: 'Naruto: Shippuden', romaji: 'Naruto: Shippuuden', links: [['PREQUEL', 2]] },
  99: { romaji: 'Some Crossover Game', links: [] },

  20: { english: "Frieren: Beyond Journey's End Season 2", romaji: 'Sousou no Frieren 2nd Season', links: [['PREQUEL', 21]] },
  21: { english: "Frieren: Beyond Journey's End", romaji: 'Sousou no Frieren', links: [['SEQUEL', 20]] },

  10: { romaji: 'Fate/Zero', links: [['SPIN_OFF', 11], ['SEQUEL', 13]] },
  11: { romaji: 'Type-Moon Gakuen: Chibichuki!', links: [['SPIN_OFF', 12]] },
  12: { romaji: 'Tsukihime', links: [] },
  13: { romaji: 'Fate/stay night', links: [['PREQUEL', 10]] },
}

const node = (id: number) => ({
  id,
  title: { english: ENTRIES[id].english ?? null, romaji: ENTRIES[id].romaji },
  synonyms: ENTRIES[id].synonyms ?? [],
})

function fakeAniList() {
  return vi.fn(async (_url: string | URL, init?: RequestInit) => {
    const { variables } = JSON.parse(String(init?.body)) as { variables: { ids?: number[]; search?: string } }
    if (variables.search !== undefined) {
      const found = Object.keys(ENTRIES).map(Number).find((id) => ENTRIES[id].romaji === variables.search)
      return new Response(JSON.stringify({ data: { Media: found === undefined ? null : { id: found } } }))
    }
    const media = (variables.ids ?? []).map((id) => ({
      ...node(id),
      relations: { edges: ENTRIES[id].links.map(([relationType, to]) => ({ relationType, node: node(to) })) },
    }))
    return new Response(JSON.stringify({ data: { Page: { media } } }))
  })
}

function shelfWith(...titles: string[]): Shelf {
  return {
    id: 'shelf',
    name: 'Animation',
    types: ['Anime'],
    items: titles.map((title, index) => ({ id: `item-${index}`, title, coverUrl: '', link: '' })),
  } as Shelf
}

describe('finding an anime or manga franchise through AniList', () => {
  it('finds Naruto for Boruto, though their titles share no first word', async () => {
    vi.stubGlobal('fetch', fakeAniList())
    expect(await findFranchiseSeries(shelfWith('Naruto'), { id: 'anilist-1', title: 'Boruto: Naruto Next Generations' }, 'anime')).toEqual({
      targetId: 'item-0',
      name: 'Naruto',
    })
  })

  it('follows links a few steps out: Boruto → Naruto → Shippuden', async () => {
    vi.stubGlobal('fetch', fakeAniList())
    expect(
      await findFranchiseSeries(shelfWith('Naruto: Shippuden'), { id: 'anilist-1', title: 'Boruto: Naruto Next Generations' }, 'anime'),
    ).toEqual({ targetId: 'item-0', name: 'Naruto: Shippuden' })
  })

  it('matches a show saved under another of its names', async () => {
    vi.stubGlobal('fetch', fakeAniList())
    expect(
      await findFranchiseSeries(shelfWith('Sousou no Frieren'), { id: 'anilist-20', title: "Frieren: Beyond Journey's End Season 2" }, 'anime'),
    ).toEqual({ targetId: 'item-0', name: 'Sousou no Frieren' })
  })

  it("counts a spin-off but doesn't follow it on into another franchise", async () => {
    vi.stubGlobal('fetch', fakeAniList())
    const fateZero = { id: 'anilist-10', title: 'Fate/Zero' }
    expect(await findFranchiseSeries(shelfWith('Tsukihime'), fateZero, 'anime')).toBeUndefined()
    expect(await findFranchiseSeries(shelfWith('Type-Moon Gakuen: Chibichuki!'), fateZero, 'anime')).toEqual({
      targetId: 'item-0',
      name: 'Type-Moon Gakuen: Chibichuki!',
    })
  })

  it('ignores links that only share characters', async () => {
    vi.stubGlobal('fetch', fakeAniList())
    expect(await findFranchiseSeries(shelfWith('Some Crossover Game'), { id: 'anilist-1', title: 'Boruto' }, 'anime')).toBeUndefined()
  })

  it("doesn't offer a show's own other name as its series", async () => {
    vi.stubGlobal('fetch', fakeAniList())
    expect(
      await findFranchiseSeries(shelfWith('Sousou no Frieren'), { id: 'anilist-21', title: "Frieren: Beyond Journey's End" }, 'anime'),
    ).toBeUndefined()
  })

  it('finds the AniList entry by title for a suggestion that came from Kitsu', async () => {
    vi.stubGlobal('fetch', fakeAniList())
    expect(await findFranchiseSeries(shelfWith('Naruto'), { id: 'kitsu-anime-555', title: 'BORUTO' }, 'anime')).toEqual({
      targetId: 'item-0',
      name: 'Naruto',
    })
  })

  it('gives up quietly when AniList turns it away', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('Too Many Requests', { status: 429 })))
    await expect(findFranchiseSeries(shelfWith('Naruto'), { id: 'anilist-1', title: 'Boruto' }, 'anime')).resolves.toBeUndefined()
  })
})

describe('a book title as AniList names the novel', () => {
  it('drops volume numbers and editions that book databases add', () => {
    expect(novelTitle('Female General and Eldest Princess 1')).toBe('Female General and Eldest Princess')
    expect(novelTitle('The Grandmaster of Demonic Cultivation Light Novel 01 HARDCOVER')).toBe(
      'The Grandmaster of Demonic Cultivation',
    )
    expect(novelTitle('Overlord, Vol. 2')).toBe('Overlord')
    expect(novelTitle('Sword Art Online (1)')).toBe('Sword Art Online')
    expect(novelTitle('Catch-22')).toBe('Catch-22')
    expect(novelTitle('Six of Crows')).toBe('Six of Crows')
  })
})

describe('pacing questions to AniList', () => {
  const realPacing = { ...aniListPacing }
  afterEach(() => Object.assign(aniListPacing, realPacing))

  /** Records waits instead of waiting, with the clock moving on by each wait. */
  function recordWaits() {
    const waits: number[] = []
    let now = 1_000_000
    aniListPacing.now = () => now
    resetAniListPacing()
    aniListPacing.wait = async (ms: number) => {
      waits.push(ms)
      now += ms
    }
    return { waits, now: () => now }
  }

  it('pauses until the minute resets when AniList says only one question is left, then carries on', async () => {
    const clock = recordWaits()
    const answers = fakeAniList()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        const answer = await answers(url, init)
        // One question left; the count resets 20 seconds from now.
        const headers = { 'X-RateLimit-Remaining': '1', 'X-RateLimit-Reset': String(clock.now() / 1000 + 20) }
        return new Response(await answer.text(), { headers })
      }),
    )
    // Boruto → Naruto → Shippuden takes two questions: the second waits.
    expect(await findFranchiseSeries(shelfWith('Naruto: Shippuden'), { id: 'anilist-1', title: 'Boruto' }, 'anime')).toEqual({
      targetId: 'item-0',
      name: 'Naruto: Shippuden',
    })
    expect(clock.waits.length).toBeGreaterThan(0)
    expect(clock.waits[0]).toBeGreaterThanOrEqual(20_000)
  })

  it('waits out a "slow down" the browser can only see as a failed request, and asks again', async () => {
    const clock = recordWaits()
    const answers = fakeAniList()
    let failures = 1
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        if (failures-- > 0) throw new TypeError('Failed to fetch')
        return answers(url, init)
      }),
    )
    expect(await findFranchiseSeries(shelfWith('Naruto'), { id: 'anilist-1', title: 'Boruto' }, 'anime')).toEqual({
      targetId: 'item-0',
      name: 'Naruto',
    })
    expect(clock.waits).toHaveLength(1)
  })

  it('lets a few questions go at once, then spaces the rest at the pace AniList allows', async () => {
    const clock = recordWaits()
    const answers = fakeAniList()
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const answer = await answers(url, init)
      return new Response(await answer.text(), { headers: { 'X-RateLimit-Limit': '30' } })
    })
    vi.stubGlobal('fetch', fetchMock)
    for (let round = 0; round < 5; round += 1) {
      forgetAniListEntries()
      await findFranchiseSeries(shelfWith('Naruto: Shippuden'), { id: 'anilist-1', title: 'Boruto' }, 'anime')
    }
    const asked = fetchMock.mock.calls.length
    const waited = clock.waits.reduce((total, ms) => total + ms, 0)
    // 30 a minute is one every 2 seconds, after the first few.
    expect(asked).toBeGreaterThan(8)
    expect(waited).toBeGreaterThanOrEqual((asked - 5) * 2000 - 1)
    expect(waited).toBeLessThanOrEqual(asked * 2000)
  })

  it("when AniList's minute is used up, waits only until that minute is over", async () => {
    const clock = recordWaits()
    const answers = fakeAniList()
    let windowStart = clock.now()
    let used = 0
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        // Like AniList: 30 questions a minute, counted from the first, then all back at once.
        if (clock.now() >= windowStart + 60_000) {
          windowStart = clock.now()
          used = 0
        }
        used += 1
        const answer = await answers(url, init)
        const headers = { 'X-RateLimit-Limit': '30', 'X-RateLimit-Remaining': String(30 - used) }
        return new Response(await answer.text(), { headers })
      }),
    )
    for (let round = 0; round < 12; round += 1) {
      forgetAniListEntries()
      await findFranchiseSeries(shelfWith('Naruto: Shippuden'), { id: 'anilist-1', title: 'Boruto' }, 'anime')
    }
    const longest = Math.max(...clock.waits)
    // Spaced at 2 seconds after the first few, the minute ends a few seconds after the last question.
    expect(longest).toBeGreaterThan(2000)
    expect(longest).toBeLessThan(20_000)
  })

  it("says the lookup failed when AniList can't be reached at all", async () => {
    recordWaits()
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))))
    const found = await findFranchise({ here: shelfWith('Naruto'), elsewhere: [] }, { id: 'anilist-1', title: 'Boruto' }, 'anime')
    expect(found).toEqual({ aniListId: 1, failed: true })
  })
})

describe('asking AniList less', () => {
  it('looks up several titles in one question, and says which it has never heard of', async () => {
    const fetchMock = vi.fn(async (_url: string | URL, init?: RequestInit) => {
      const { variables } = JSON.parse(String(init?.body)) as { variables: Record<string, string> }
      const data = Object.fromEntries(
        Object.entries(variables).map(([name, search]) => {
          const found = Object.keys(ENTRIES).map(Number).find((id) => ENTRIES[id].romaji === search)
          return [name.replace('s', 't'), { media: found === undefined ? [] : [{ id: found }] }]
        }),
      )
      return new Response(JSON.stringify({ data }))
    })
    vi.stubGlobal('fetch', fetchMock)
    const ids = await findAniListIds(['NARUTO', 'BORUTO', 'Fate/Zero', 'Not on AniList'], 'anime')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect([...ids]).toEqual([
      ['NARUTO', 2],
      ['BORUTO', 1],
      ['Fate/Zero', 10],
      ['Not on AniList', null],
    ])
  })

  it('walks a franchise only once: the next entry in it needs no more questions', async () => {
    forgetAniListEntries()
    const fetchMock = fakeAniList()
    vi.stubGlobal('fetch', fetchMock)
    await findFranchiseSeries(shelfWith('Naruto: Shippuden'), { id: 'anilist-1', title: 'Boruto' }, 'anime')
    const askedFirst = fetchMock.mock.calls.length
    expect(await findFranchiseSeries(shelfWith('Naruto: Shippuden'), { id: 'anilist-3', title: 'Boruto: Naruto the Movie' }, 'anime')).toEqual({
      targetId: 'item-0',
      name: 'Naruto: Shippuden',
    })
    expect(fetchMock.mock.calls.length).toBe(askedFirst)
  })
})
