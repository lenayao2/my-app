import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

type User = ReturnType<typeof userEvent.setup>

const entry = (id: number, english: string, format: string, country: string, isAdult = false, synonyms: string[] = []) => ({
  id,
  title: { english, romaji: english },
  synonyms,
  format,
  countryOfOrigin: country,
  isAdult,
  startDate: { year: 2021 },
  coverImage: { extraLarge: `https://img.example/${id}.jpg`, large: null },
})

const ON_ANILIST = [
  entry(1, 'Buying a Classmate Once a Week', 'NOVEL', 'JP'),
  entry(2, 'Buying a Classmate Once a Week', 'MANGA', 'JP'),
  entry(3, 'Sadistic Beauty', 'MANGA', 'KR', true),
  // AniList's main title for both side stories is "Epilogue"; "Side Story" is only another name.
  entry(4, 'Sadistic Beauty: Epilogue', 'MANGA', 'KR', true, ['Sadistic Beauty: Side Story A']),
  entry(5, 'Sadistic Beauty: Epilogue', 'MANGA', 'KR', true, ['Sadistic Beauty: Side Story B']),
]
const wordsIn = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
/** Like AniList: every typed word starts a word of the title or one of its other names. */
const found = (each: (typeof ON_ANILIST)[number], search: string) =>
  [each.title.english, ...each.synonyms].some((name) =>
    wordsIn(search).every((word) => wordsIn(name).some((nameWord) => nameWord.startsWith(word))),
  )

/**
 * A fake AniList that honours its filters (type, format, and leaving out 18+
 * when asked to), an Open Library that only knows Crier's War, and nothing else.
 */
function fakeDatabases() {
  return vi.fn(async (url: string | URL, init?: RequestInit) => {
    const address = String(url)
    if (address.startsWith('https://openlibrary.org/search.json')) {
      const query = new URL(address).searchParams.get('q')?.toLowerCase() ?? ''
      const docs = [{ key: '/works/OL2W', title: "Crier's War" }].filter((doc) => doc.title.toLowerCase().startsWith(query))
      return new Response(JSON.stringify({ docs }))
    }
    if (address.startsWith('https://kitsu.io/api/edge/manga')) {
      // Kitsu sometimes has an entry with no title at all.
      const blank = { id: '9', attributes: { canonicalTitle: '', titles: {}, subtype: 'manga', startDate: null, posterImage: null } }
      return new Response(JSON.stringify({ data: [blank] }))
    }
    if (!address.startsWith('https://graphql.anilist.co')) return new Response('', { status: 404 })
    const { query, variables } = JSON.parse(String(init?.body)) as {
      query: string
      variables: { search?: string; type?: string; format?: string }
    }
    if (variables.search === undefined) return new Response('', { status: 404 })
    const search = variables.search.toLowerCase()
    const leavesOutAdult = /isAdult:\s*false/.test(query)
    const media = ON_ANILIST.filter(
      (each) =>
        found(each, search) &&
        (variables.type !== 'ANIME') &&
        (variables.format === undefined || each.format === variables.format) &&
        !(leavesOutAdult && each.isAdult),
    )
    return new Response(JSON.stringify({ data: { Page: { media } } }))
  })
}

async function goToShelf(user: User, sectionName: string, shelfName: string) {
  const sidebar = screen.getByRole('navigation', { name: 'Library' })
  await user.click(within(sidebar).getByRole('button', { name: sectionName }))
  await user.click(within(sidebar).getByRole('button', { name: new RegExp(`^${shelfName}\\d`) }))
}

async function suggestionsFor(user: User, shelfName: string, typed: string) {
  await user.click(screen.getByRole('button', { name: `Add item to ${shelfName}` }))
  const dialog = screen.getByRole('dialog')
  await user.type(within(dialog).getByLabelText(/^Title/), typed)
  return { dialog, suggestions: await within(dialog).findByRole('list', { name: 'Matching titles' }) }
}

describe('finding web novels and 18+ titles while adding', () => {
  it('suggests web novels AniList knows on Novels, tagged Web novel, alongside books', async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Novels')
    const { dialog, suggestions } = await suggestionsFor(user, 'Novels', 'buying a classmate')
    const novel = within(suggestions).getByRole('button', { name: /^Buying a Classmate Once a Week/ })
    expect(novel).toHaveTextContent('Web novel')
    // Only the novel: its manga belongs on Webcomics & Manga.
    expect(within(suggestions).getAllByRole('button', { name: /^Buying a Classmate/ })).toHaveLength(1)

    await user.click(novel)
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
    expect(screen.getByRole('button', { name: 'Open Buying a Classmate Once a Week' })).toBeInTheDocument()
  })

  it('still suggests books on Novels', async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Novels')
    const { suggestions } = await suggestionsFor(user, 'Novels', 'crier')
    expect(within(suggestions).getByRole('button', { name: /^Crier's War/ })).toBeInTheDocument()
  })

  it("shows a side story by the name typed, both A and B, and saves that name; no blank suggestions", async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    const { dialog, suggestions } = await suggestionsFor(user, 'Webcomics & Manga', 'sadistic beauty side story')
    expect(within(suggestions).getByRole('button', { name: /^Sadistic Beauty: Side Story A/ })).toBeInTheDocument()
    expect(within(suggestions).getByRole('button', { name: /^Sadistic Beauty: Side Story B/ })).toBeInTheDocument()
    // Only the two side stories: no blank one from Kitsu.
    expect(within(suggestions).getAllByRole('button')).toHaveLength(2)

    await user.click(within(suggestions).getByRole('button', { name: /^Sadistic Beauty: Side Story B/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
    expect(screen.getByRole('button', { name: 'Open Sadistic Beauty: Side Story B' })).toBeInTheDocument()
  })

  it('still shows the main title first when that is what was typed', async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    const { suggestions } = await suggestionsFor(user, 'Webcomics & Manga', 'sadistic beauty')
    expect(within(suggestions).getAllByRole('button')[0]).toHaveTextContent(/^Sadistic Beauty(?!:)/)
  })

  it('suggests titles AniList marks 18+', async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    const { suggestions } = await suggestionsFor(user, 'Webcomics & Manga', 'sadistic')
    expect(within(suggestions).getByRole('button', { name: /^Sadistic Beauty(?!:)/ })).toHaveTextContent('Manhwa')
  })
})
