import { describe, expect, it } from 'vitest'
import { createStarterLibrary } from './library'
import { createShelf } from './library'
import {
  aniListType,
  kitsuType,
  mergeMatches,
  searchSourceFor,
  rawgPictureFor,
  startsWithFirst,
  steamCoverFor,
  wikipediaMatches,
  wikipediaSearchText,
  withTvmazeDetails,
} from './titleSearch'

describe('searchSourceFor', () => {
  it('picks a database for each shelf by the types it holds', () => {
    const [watch, read, games] = createStarterLibrary().sections
    expect(watch.shelves.map(searchSourceFor)).toEqual(['anime', 'liveAction'])
    expect(read.shelves.map(searchSourceFor)).toEqual(['books', 'manga'])
    expect(games.shelves.map(searchSourceFor)).toEqual(['games', 'games'])
    expect(searchSourceFor(createShelf('Retro games', ['Game']))).toBe('games')
  })
})

describe('aniListType', () => {
  it("maps AniList formats and countries onto Lena's types", () => {
    expect(aniListType({ format: 'TV', countryOfOrigin: 'JP' })).toBe('Anime')
    expect(aniListType({ format: 'MOVIE', countryOfOrigin: 'JP' })).toBe('Anime movie')
    expect(aniListType({ format: 'MANGA', countryOfOrigin: 'KR' })).toBe('Manhwa')
    expect(aniListType({ format: 'MANGA', countryOfOrigin: 'CN' })).toBe('Manhua')
    expect(aniListType({ format: 'MANGA', countryOfOrigin: 'JP' })).toBe('Manga')
    expect(aniListType({ format: 'NOVEL', countryOfOrigin: 'JP' })).toBe('Web novel')
    expect(aniListType({ format: 'MANGA', countryOfOrigin: 'US' })).toBe('Webcomic')
  })
})

describe('kitsuType', () => {
  it("maps Kitsu's subtypes onto Lena's types", () => {
    expect(kitsuType('TV')).toBe('Anime')
    expect(kitsuType('movie')).toBe('Anime movie')
    expect(kitsuType('manhwa')).toBe('Manhwa')
    expect(kitsuType('novel')).toBeUndefined()
    expect(kitsuType('oel')).toBe('Webcomic')
  })
})

describe('mergeMatches', () => {
  const match = (id: string, title: string, names: string[]) => ({
    id,
    title,
    coverUrl: '',
    names,
  })

  it('keeps the first list on top and drops the same title from the second', () => {
    const merged = mergeMatches(
      [match('a1', 'Frieren: Beyond Journey’s End', ['Frieren: Beyond Journey’s End'])],
      [
        match('k1', "Frieren: Beyond Journey's End", [
          'Sousou no Frieren',
          "Frieren: Beyond Journey's End",
        ]),
        match('k2', 'Isshuukan Friends.', ['Isshuukan Friends.']),
      ],
    )
    expect(merged.map((item) => item.id)).toEqual(['a1', 'k2'])
  })

  it('keeps two entries from the same list that share a name, like a side story A and B', () => {
    const merged = mergeMatches(
      [
        match('a1', 'Sadistic Beauty: Side Story A', ['Sadistic Beauty: Epilogue', 'Sadistic Beauty: Side Story A']),
        match('a2', 'Sadistic Beauty: Side Story B', ['Sadistic Beauty: Epilogue', 'Sadistic Beauty: Side Story B']),
      ],
      [],
    )
    expect(merged.map((item) => item.id)).toEqual(['a1', 'a2'])
  })

  it('drops suggestions with no title', () => {
    const merged = mergeMatches([match('a1', 'Sadistic Beauty', ['Sadistic Beauty'])], [match('k1', ' ', [''])])
    expect(merged.map((item) => item.id)).toEqual(['a1'])
  })

  it('stops at six matches', () => {
    const many = Array.from({ length: 10 }, (_, index) =>
      match(`k${index}`, `Title ${index}`, [`Title ${index}`]),
    )
    expect(mergeMatches([], many)).toHaveLength(6)
  })
})

describe('wikipediaSearchText', () => {
  it('finds titles starting with what was typed, among pages with the right info box', () => {
    expect(wikipediaSearchText('sever', 'Infobox television')).toBe(
      'intitle:sever* hastemplate:"Infobox television"',
    )
    expect(wikipediaSearchText(' Young "Lad ', 'Infobox film')).toBe(
      'intitle:young intitle:lad* hastemplate:"Infobox film"',
    )
  })
})

describe('wikipediaMatches', () => {
  const pages = {
    7: { pageid: 7, index: 2, title: 'Dune: Part Two', description: '2024 film' },
    5: { pageid: 5, index: 1, title: 'Dune (2021 film)', description: 'Film by Denis Villeneuve' },
    8: { pageid: 8, index: 3, title: 'Severance (TV series)', description: 'American series' },
  }

  it('keeps search order, tidies titles, and takes the year from the title or summary', () => {
    expect(
      wikipediaMatches(pages, 'Movie').map((match) => [match.title, match.year, match.type]),
    ).toEqual([
      ['Dune', 2021, 'Movie'],
      ['Dune: Part Two', 2024, 'Movie'],
      ['Severance', undefined, 'Movie'],
    ])
  })
})

describe('withTvmazeDetails', () => {
  it("adds a show's poster and first year from TVmaze", () => {
    const show = { title: 'Severance', coverUrl: '', id: 'w', type: 'Show', names: ['Severance'] }
    expect(
      withTvmazeDetails(show, {
        premiered: '2022-02-18',
        image: { original: 'https://example.com/severance.jpg', medium: null },
      }),
    ).toEqual({ ...show, year: 2022, coverUrl: 'https://example.com/severance.jpg' })
    expect(withTvmazeDetails(show, undefined)).toEqual(show)
  })
})

describe('startsWithFirst', () => {
  it('puts titles starting with what was typed first, keeping the order otherwise', () => {
    const named = (title: string) => ({ id: title, title, coverUrl: '', names: [title] })
    const results = ["Jodorowsky's Dune", 'Dune Warriors', 'The Dunera Boys', 'Dune'].map(named)
    expect(startsWithFirst(results, 'dune').map((match) => match.title)).toEqual([
      'Dune Warriors',
      'Dune',
      "Jodorowsky's Dune",
      'The Dunera Boys',
    ])
  })
})

describe('steamCoverFor', () => {
  it("finds a game's Steam cover, preferring the same name", () => {
    const deals = [
      { external: 'Hollow Knight and Soundtracks', steamAppID: null },
      { external: 'Hollow Knight: Silksong', steamAppID: '1030300' },
      { external: 'Hollow Knight', steamAppID: '367520' },
    ]
    expect(steamCoverFor(deals, 'Hollow Knight')).toBe(
      'https://cdn.cloudflare.steamstatic.com/steam/apps/367520/library_600x900.jpg',
    )
    expect(steamCoverFor(deals, 'Celeste')).toBe('')
  })
})

describe('rawgPictureFor', () => {
  it("finds a game's RAWG picture by its name", () => {
    const games = [
      { name: 'Genshin Impact', background_image: 'https://media.rawg.io/genshin.jpg' },
      { name: 'Honkai: Star Rail', background_image: null },
    ]
    expect(rawgPictureFor(games, 'Genshin Impact')).toBe('https://media.rawg.io/genshin.jpg')
    expect(rawgPictureFor(games, 'Honkai: Star Rail')).toBe('')
    expect(rawgPictureFor(games, 'Valorant')).toBe('')
  })

  it('also accepts a longer RAWG name ending with the title', () => {
    const games = [
      { name: 'Persona 3 Reload', background_image: 'https://media.rawg.io/reload.jpg' },
      { name: 'Shin Megami Tensei: Persona 3', background_image: 'https://media.rawg.io/p3.jpg' },
    ]
    expect(rawgPictureFor(games, 'Persona 3')).toBe('https://media.rawg.io/p3.jpg')
  })
})
