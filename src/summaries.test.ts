import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchSummary, shortSummary } from './summaries'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('a short summary', () => {
  it('drops markup and source notes, and keeps it to a few sentences', () => {
    const raw =
      'The adventure is over.<br><br>Frieren <i>outlives</i> her party. She sets out again. She learns. She grows.\n\n(Source: Crunchyroll)'
    expect(shortSummary(raw)).toBe('The adventure is over. Frieren outlives her party. She sets out again.')
  })

  it('cuts a very long sentence short', () => {
    const long = `${'word '.repeat(200)}end.`
    expect(shortSummary(long).length).toBeLessThanOrEqual(400)
    expect(shortSummary(long).endsWith('…')).toBe(true)
  })
})

describe('fetching a summary for a picked title', () => {
  it('asks AniList by its id', async () => {
    const fetchSpy = vi.fn(async () => new Response(JSON.stringify({ data: { Media: { description: 'An elf mage.<br>Life goes on.' } } })))
    vi.stubGlobal('fetch', fetchSpy)
    expect(await fetchSummary({ id: 'anilist-154587', title: 'Frieren' })).toEqual({ text: 'An elf mage. Life goes on.', source: 'AniList' })
  })

  it("reads an Open Library work's description, plain or wrapped", async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ description: { type: '/type/text', value: 'Mare is a Red.' } })))
    expect(await fetchSummary({ id: 'openlibrary-/works/OL2W', title: 'Glass Sword' })).toEqual({ text: 'Mare is a Red.', source: 'Open Library' })
  })

  it("takes the opening of a Wikipedia article", async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ query: { pages: { 12: { extract: 'Arcane is a series.' } } } })))
    expect(await fetchSummary({ id: 'wikipedia-12', title: 'Arcane' })).toEqual({ text: 'Arcane is a series.', source: 'Wikipedia' })
  })

  it('gives nothing when the database has no description', async () => {
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ title: 'Piranesi' })))
    expect(await fetchSummary({ id: 'openlibrary-/works/OL5W', title: 'Piranesi' })).toBeUndefined()
  })
})

describe('Google Books, for books Open Library has no description of', () => {
  /** Open Library knows the book but says nothing about it; Google Books has its blurb. */
  function fakeDatabases(googleTitle: string) {
    return vi.fn(async (url: string | URL) => {
      const address = decodeURIComponent(String(url))
      if (address.startsWith('https://www.googleapis.com/books/v1/volumes')) {
        return new Response(
          JSON.stringify({ items: [{ volumeInfo: { title: googleTitle, description: '<p>The queens must fight.</p>' } }] }),
        )
      }
      return new Response(JSON.stringify({ title: 'Five Dark Fates' }))
    })
  }

  it("uses Google Books' blurb when there's a key", async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key')
    const fetchSpy = fakeDatabases('Five Dark Fates')
    vi.stubGlobal('fetch', fetchSpy)
    expect(await fetchSummary({ id: 'openlibrary-/works/OL20119855W', title: 'Five Dark Fates', author: 'Kendare Blake' })).toEqual({
      text: 'The queens must fight.',
      source: 'Google Books',
    })
    const googleAsk = new URL(String(fetchSpy.mock.calls.at(-1)?.[0])).searchParams
    expect(googleAsk.get('q')).toBe('intitle:"Five Dark Fates" inauthor:"Kendare Blake"')
    expect(googleAsk.get('key')).toBe('test-key')
  })

  it('skips Google Books without a key', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', '')
    const fetchSpy = fakeDatabases('Five Dark Fates')
    vi.stubGlobal('fetch', fetchSpy)
    expect(await fetchSummary({ id: 'openlibrary-/works/OL20119855W', title: 'Five Dark Fates' })).toBeUndefined()
    expect(fetchSpy.mock.calls.some(([url]) => String(url).includes('googleapis'))).toBe(false)
  })

  it("ignores a Google Books result that isn't the same book", async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key')
    vi.stubGlobal('fetch', fakeDatabases('Fire Emblem: The Official Guide'))
    expect(await fetchSummary({ id: 'openlibrary-/works/OL20119855W', title: 'Five Dark Fates' })).toBeUndefined()
  })
})
