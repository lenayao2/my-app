import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

type User = ReturnType<typeof userEvent.setup>

/** A fake Open Library that knows Glass Sword is book 2 of the Red Queen series. */
function fakeOpenLibrary() {
  return vi.fn(async (url: string | URL) => {
    const address = decodeURIComponent(String(url)).replaceAll('+', ' ')
    const json = (body: unknown) => new Response(JSON.stringify(body))
    if (address.startsWith('https://openlibrary.org/search.json')) {
      return json({
        docs: address.toLowerCase().includes('glass')
          ? [{ key: '/works/OL2W', title: 'Glass Sword', first_publish_year: 2016 }]
          : address.toLowerCase().includes('piranesi')
            ? [{ key: '/works/OL5W', title: 'Piranesi', first_publish_year: 2020 }]
            : [],
      })
    }
    if (address === 'https://openlibrary.org/works/OL2W.json') {
      return json({ series: [{ series: { key: '/series/OL9L' }, position: '2' }] })
    }
    if (address === 'https://openlibrary.org/works/OL5W.json') return json({ title: 'Piranesi' })
    if (address === 'https://openlibrary.org/series/OL9L/seeds.json') {
      return json({
        entries: ['Red Queen', 'Glass Sword', "King's Cage", 'War Storm'].map((title) => ({ title })),
      })
    }
    return new Response('', { status: 404 })
  })
}

async function openNovelsForm(user: User) {
  if (screen.queryByRole('button', { name: 'Add item to Novels' }) === null) {
    await user.click(screen.getByRole('button', { name: 'Read' }))
  }
  await user.click(screen.getByRole('button', { name: 'Add item to Novels' }))
  return screen.getByRole('dialog')
}

describe('finding a book series through Open Library', () => {
  it("offers the series when a picked book's series has a book already on the shelf", async () => {
    vi.stubGlobal('fetch', fakeOpenLibrary())
    const user = userEvent.setup()
    render(<App />)
    let form = await openNovelsForm(user)
    await user.type(within(form).getByLabelText('Title'), 'Red Queen')
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    form = await openNovelsForm(user)
    await user.type(within(form).getByLabelText('Title'), 'glass sword')
    await user.click(await within(form).findByRole('button', { name: /Glass Sword/ }))
    const offer = await within(form).findByRole('checkbox', { name: 'Add to the “Red Queen” series' })
    await user.click(offer)
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    expect(screen.getByRole('button', { name: 'Open series Red Queen' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open Glass Sword' })).toBeNull()
  })

  it('offers nothing for a book that is in no series', async () => {
    vi.stubGlobal('fetch', fakeOpenLibrary())
    const user = userEvent.setup()
    render(<App />)
    const form = await openNovelsForm(user)
    await user.type(within(form).getByLabelText('Title'), 'piranesi')
    await user.click(await within(form).findByRole('button', { name: /Piranesi/ }))
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(within(form).queryByRole('checkbox', { name: /series/ })).toBeNull()
  })
})

/**
 * A fake Open Library and Google Books for books whose series no database
 * records: only the blurb, or an edition's series note, names the earlier book.
 */
function fakeBookDatabases() {
  const books: Record<
    string,
    {
      work: string
      author: string
      blurb?: string
      editionSeries?: string[]
      /** Several Google Books copies of one book, each with its own subtitle and blurb. */
      copies?: { subtitle?: string; description: string }[]
    }
  > = {
    "crier's war": { work: 'OL10W', author: 'Nina Varela' },
    'iron heart': {
      work: 'OL11W',
      author: 'Nina Varela',
      blurb: 'Nina Varela delivers a stunning sequel to the queer epic fantasy Crier’s War.',
    },
    'three dark crowns': { work: 'OL20W', author: 'Kendare Blake' },
    'one dark throne': { work: 'OL21W', author: 'Kendare Blake', editionSeries: ['Three dark crowns -- [2]'] },
    'anna dressed in blood': {
      work: 'OL22W',
      author: 'Kendare Blake',
      blurb: 'From Kendare Blake, the bestselling author of Three Dark Crowns, a haunting ghost story.',
    },
    'girls of paper and fire': { work: 'OL40W', author: 'Natasha Ngan' },
    'girls of storm and shadow': {
      work: 'OL41W',
      author: 'Natasha Ngan',
      copies: [
        { description: 'Lei, the naive country girl, is now known as the Moonchosen.' },
        { subtitle: 'Girls of Paper and Fire Series, Book 2', description: 'In this mesmerizing sequel, Lei and Wren have escaped.' },
      ],
    },
    'lady smoke': {
      work: 'OL30W',
      author: 'Laura Sebastian',
      blurb: 'An epic fantasy perfect for fans of Three Dark Crowns.',
    },
  }
  const titled = (key: string) => key.replace(/(^|\s)\S/g, (letter) => letter.toUpperCase())
  return vi.fn(async (url: string | URL) => {
    const address = new URL(String(url))
    const json = (body: unknown) => new Response(JSON.stringify(body))
    if (address.href.startsWith('https://openlibrary.org/search.json')) {
      const asked = (address.searchParams.get('q') ?? address.searchParams.get('title') ?? '').toLowerCase()
      return json({
        docs: Object.entries(books)
          .filter(([title]) => title === asked)
          .map(([title, book]) => ({ key: `/works/${book.work}`, title: titled(title), author_name: [book.author] })),
      })
    }
    const book = Object.entries(books).find(([, each]) => address.pathname.startsWith(`/works/${each.work}`))
    if (address.hostname === 'openlibrary.org' && book) {
      if (address.pathname.endsWith('/editions.json')) {
        return json({ entries: [{ series: book[1].editionSeries ?? [] }] })
      }
      return json({ title: titled(book[0]) })
    }
    if (address.hostname === 'www.googleapis.com') {
      const asked = /intitle:"([^"]+)"/.exec(address.searchParams.get('q') ?? '')?.[1].toLowerCase() ?? ''
      const found = books[asked]
      const copies = found?.copies ?? (found?.blurb ? [{ description: found.blurb }] : [])
      return json({ items: copies.map((copy) => ({ volumeInfo: { title: titled(asked), ...copy } })) })
    }
    return new Response('', { status: 404 })
  })
}

/** Adds a book to Novels: picked from the suggestions, or typed in by hand (so no author is saved). */
async function addNovel(user: User, title: string, how: 'picked' | 'typed') {
  const form = await openNovelsForm(user)
  await user.type(within(form).getByLabelText('Title'), how === 'picked' ? title.toLowerCase() : title)
  if (how === 'picked') {
    const suggestions = await within(form).findByRole('list', { name: 'Matching titles' })
    await user.click(within(suggestions).getByRole('button', { name: new RegExp(title, 'i') }))
    expect(within(form).getByLabelText('Title')).not.toHaveValue(title.toLowerCase())
  }
  return form
}

describe('finding a book series through its blurb, when no database records it', () => {
  it("offers Crier's War for Iron Heart: same author, and the blurb names it", async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key')
    vi.stubGlobal('fetch', fakeBookDatabases())
    const user = userEvent.setup()
    render(<App />)
    // Typed in by hand, so the app has to look its author up.
    let form = await addNovel(user, "Crier's War", 'typed')
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    form = await addNovel(user, 'Iron Heart', 'picked')
    await user.click(await within(form).findByRole('checkbox', { name: 'Add to the “Crier\'s War” series' }))
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))
    expect(screen.getByRole('button', { name: "Open series Crier's War" })).toBeInTheDocument()
  })

  it("offers Three Dark Crowns for One Dark Throne from an edition's series note", async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', '')
    vi.stubGlobal('fetch', fakeBookDatabases())
    const user = userEvent.setup()
    render(<App />)
    let form = await addNovel(user, 'Three Dark Crowns', 'picked')
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    form = await addNovel(user, 'One Dark Throne', 'picked')
    expect(await within(form).findByRole('checkbox', { name: 'Add to the “Three Dark Crowns” series' })).not.toBeChecked()
  })

  it('reads every Google Books copy of a book, as only one may name its series', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key')
    vi.stubGlobal('fetch', fakeBookDatabases())
    const user = userEvent.setup()
    render(<App />)
    let form = await addNovel(user, 'Girls of Paper and Fire', 'picked')
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    form = await addNovel(user, 'Girls of Storm and Shadow', 'picked')
    expect(
      await within(form).findByRole('checkbox', { name: 'Add to the “Girls Of Paper And Fire” series' }),
    ).toBeInTheDocument()
  })

  it('offers nothing for a book by the same author whose blurb names nothing on the shelf', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key')
    vi.stubGlobal('fetch', fakeBookDatabases())
    const user = userEvent.setup()
    render(<App />)
    let form = await addNovel(user, 'Three Dark Crowns', 'picked')
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    form = await addNovel(user, 'Anna Dressed in Blood', 'picked')
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(within(form).queryByRole('checkbox', { name: /series/ })).toBeNull()
  })

  it("offers nothing when the blurb names a shelf book by someone else (\"for fans of…\")", async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key')
    vi.stubGlobal('fetch', fakeBookDatabases())
    const user = userEvent.setup()
    render(<App />)
    let form = await addNovel(user, 'Three Dark Crowns', 'picked')
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    form = await addNovel(user, 'Lady Smoke', 'picked')
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(within(form).queryByRole('checkbox', { name: /series/ })).toBeNull()
  })
})

describe('finding book series among what is already on Novels', () => {
  it('suggests One Dark Throne with Three Dark Crowns, but not Anna Dressed in Blood', async () => {
    vi.stubEnv('VITE_GOOGLE_BOOKS_KEY', 'test-key')
    vi.stubGlobal('fetch', fakeBookDatabases())
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Three Dark Crowns', 'One Dark Throne', 'Anna Dressed in Blood']) {
      const form = await addNovel(user, title, 'typed')
      await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))
    }
    await user.click(screen.getByRole('button', { name: 'More for Novels' }))
    await user.click(screen.getByRole('menuitem', { name: 'Find series' }))
    const dialog = screen.getByRole('dialog', { name: 'Find series on “Novels”' })
    const suggestion = await within(dialog).findByRole('checkbox', { name: /Three Dark Crowns ← One Dark Throne/ }, { timeout: 3000 })
    expect(suggestion).not.toBeChecked()
    expect(within(dialog).queryByRole('checkbox', { name: /Anna Dressed in Blood/ })).toBeNull()
  })
})
