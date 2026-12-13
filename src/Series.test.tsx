import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { dragOverAt } from './testDrag'

type User = ReturnType<typeof userEvent.setup>

async function addToAnimation(user: User, title: string) {
  await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
  const dialog = screen.getByRole('dialog')
  await user.type(within(dialog).getByLabelText(/^Title/), title)
  await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
}

/** Opens an item's pop-up and adds it to a series (or starts one with another item). */
async function addToSeries(user: User, title: string, target: string) {
  await user.click(screen.getByRole('button', { name: `Open ${title}` }))
  const popUp = screen.getByRole('dialog', { name: title })
  await user.selectOptions(within(popUp).getByLabelText('Add to series'), target)
  await user.click(within(popUp).getByRole('button', { name: 'Close' }))
}

describe('series in the library', () => {
  it('groups items into one series card from the pop-up, with its progress', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Fairy Tail', 'Frieren', 'Fairy Tail Season 2']) await addToAnimation(user, title)
    await addToSeries(user, 'Fairy Tail Season 2', 'Fairy Tail')

    expect(screen.getByRole('button', { name: 'Open series Fairy Tail' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open Fairy Tail Season 2' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Open Fairy Tail' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Open Frieren' })).toBeInTheDocument()
    expect(screen.getByText('2 / 2 watched')).toBeInTheDocument()
  })

  it('opens a series to its entries; an entry opens its own pop-up and closing it returns to the series', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Fairy Tail', 'Fairy Tail Season 2']) await addToAnimation(user, title)
    await addToSeries(user, 'Fairy Tail Season 2', 'Fairy Tail')

    await user.click(screen.getByRole('button', { name: 'Open series Fairy Tail' }))
    const series = screen.getByRole('dialog', { name: 'Series: Fairy Tail' })
    const entries = within(series).getAllByRole('button', { name: /^Open Fairy Tail/ })
    expect(entries.map((entry) => entry.getAttribute('aria-label'))).toEqual([
      'Open Fairy Tail',
      'Open Fairy Tail Season 2',
    ])

    await user.click(within(series).getByRole('button', { name: 'Open Fairy Tail Season 2' }))
    const entry = screen.getByRole('dialog', { name: 'Fairy Tail Season 2' })
    await user.click(within(entry).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: 'Fairy Tail Season 2' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Series: Fairy Tail' })).toBeInTheDocument()
  })

  it('renames a series, and takes an entry back out', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Fairy Tail', 'Fairy Tail Season 2']) await addToAnimation(user, title)
    await addToSeries(user, 'Fairy Tail Season 2', 'Fairy Tail')
    await user.click(screen.getByRole('button', { name: 'Open series Fairy Tail' }))
    const series = screen.getByRole('dialog', { name: 'Series: Fairy Tail' })

    await user.click(within(series).getByRole('button', { name: 'Rename series Fairy Tail' }))
    const name = within(series).getByLabelText('New series name')
    await user.clear(name)
    await user.type(name, 'Fairy Tail (all){Enter}')
    expect(screen.getByRole('button', { name: 'Open series Fairy Tail (all)' })).toBeInTheDocument()

    const renamed = screen.getByRole('dialog', { name: 'Series: Fairy Tail (all)' })
    await user.click(within(renamed).getByRole('button', { name: 'Take Fairy Tail Season 2 out of the series' }))
    // A series of one isn't a series: both are back on the shelf on their own.
    expect(screen.queryByRole('dialog', { name: /^Series:/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'Open Fairy Tail' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open Fairy Tail Season 2' })).toBeInTheDocument()
  })

  it('keeps the cover and link under the cover; series sits beside it, under the rating', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Fairy Tail', 'Fairy Tail Season 2', 'Frieren']) await addToAnimation(user, title)
    await addToSeries(user, 'Fairy Tail Season 2', 'Fairy Tail')
    await user.click(screen.getByRole('button', { name: 'Open series Fairy Tail' }))
    await user.click(screen.getByRole('button', { name: 'Open Fairy Tail Season 2' }))
    const popUp = screen.getByRole('dialog', { name: 'Fairy Tail Season 2' })

    const underCover = popUp.querySelector('.item-detail-cover-column')!
    expect(within(underCover as HTMLElement).getByText('Upload cover image', { exact: false })).toBeInTheDocument()
    expect(within(underCover as HTMLElement).getByRole('button', { name: /Edit link/ })).toBeInTheDocument()
    expect(underCover.contains(within(popUp).getByLabelText('Add to series'))).toBe(false)
    expect(underCover.contains(within(popUp).getByRole('button', { name: 'Take out of series' }))).toBe(false)
    // Series comes after the rating and before the notes.
    const order = (element: Element) => [...popUp.querySelectorAll('*')].indexOf(element)
    const series = within(popUp).getByLabelText('Add to series')
    expect(order(series)).toBeGreaterThan(order(within(popUp).getByText('Your rating')))
    expect(order(series)).toBeLessThan(order(within(popUp).getByLabelText('My notes')))

    // What's changed most stays beside the cover: type and favourite share a row; status, rating and notes follow.
    const typeRow = within(popUp).getByLabelText('Type').parentElement!
    expect(within(typeRow).getByRole('button', { name: /favourite/i })).toBeInTheDocument()
    expect(underCover.contains(within(popUp).getByLabelText('My notes'))).toBe(false)
  })

  it('keeps the series controls short so the entries get the room', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Fairy Tail', 'Fairy Tail Season 2']) await addToAnimation(user, title)
    await addToSeries(user, 'Fairy Tail Season 2', 'Fairy Tail')
    await user.click(screen.getByRole('button', { name: 'Open series Fairy Tail' }))
    const series = screen.getByRole('dialog', { name: 'Series: Fairy Tail' })

    expect(within(series).getByRole('button', { name: 'Take Fairy Tail Season 2 out of the series' })).toHaveTextContent(/^×$/)
    expect(within(series).getByRole('button', { name: 'Use Fairy Tail Season 2 as cover' })).toHaveTextContent(/^Cover$/)

    await user.click(within(series).getByRole('button', { name: 'Open Fairy Tail Season 2' }))
    const popUp = screen.getByRole('dialog', { name: 'Fairy Tail Season 2' })
    const remove = within(popUp).getByRole('button', { name: 'Take out of series' })
    expect(remove).toHaveTextContent(/^Remove$/)
    // On the same line as what it's part of.
    expect(remove.parentElement).toHaveTextContent(/^Part of “Fairy Tail”/)
  })
})

/** A card's place on the shelf, 100 pixels wide, so drops can aim at its edges or middle. */
function slot(name: string): HTMLElement {
  const li = screen.getByRole('button', { name }).closest('li') as HTMLElement
  vi.spyOn(li, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 0, width: 100, height: 150 }))
  return li
}

/** Drags one card over another at `x` (0–100 across it), then drops it there. */
function drag(from: string, onto: string, x: number, drop = true) {
  const dataTransfer = { setData: () => {}, effectAllowed: '' }
  fireEvent.dragStart(slot(from), { dataTransfer })
  dragOverAt(slot(onto), x, dataTransfer)
  if (drop) fireEvent.drop(slot(onto), { dataTransfer })
}

describe('grouping by dragging one card onto another', () => {
  it('starts a series when a card is dropped on the middle of another, saying so while hovering', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Fairy Tail', 'Frieren', 'Fairy Tail Season 2']) await addToAnimation(user, title)

    drag('Open Fairy Tail Season 2', 'Open Fairy Tail', 50, false)
    expect(within(slot('Open Fairy Tail')).getByText('Add to series')).toBeInTheDocument()
    fireEvent.drop(slot('Open Fairy Tail'), { dataTransfer: { setData: () => {} } })

    expect(screen.getByRole('button', { name: 'Open series Fairy Tail' })).toBeInTheDocument()
    expect(screen.getByText('2 / 2 watched')).toBeInTheDocument()
    expect(screen.queryByText('Add to series')).toBeNull()
  })

  it('adds a card dropped on a series to the end of it', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Fairy Tail', 'Fairy Tail Season 2', 'Dragon Cry']) await addToAnimation(user, title)
    drag('Open Fairy Tail Season 2', 'Open Fairy Tail', 50)
    drag('Open Dragon Cry', 'Open series Fairy Tail', 50)

    expect(screen.getByText('3 / 3 watched')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Open series Fairy Tail' }))
    const series = screen.getByRole('dialog', { name: 'Series: Fairy Tail' })
    expect(within(series).getAllByRole('button', { name: /^Open / }).map((entry) => entry.getAttribute('aria-label'))).toEqual([
      'Open Fairy Tail',
      'Open Fairy Tail Season 2',
      'Open Dragon Cry',
    ])
  })

  it('still reorders when dropped on the edge of a card', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Frieren', 'Arcane', 'Lazarus']) await addToAnimation(user, title)
    drag('Open Lazarus', 'Open Frieren', 90)
    const titles = within(screen.getByRole('region', { name: 'Animation' }))
      .getAllByRole('button', { name: /^Open / })
      .map((button) => button.getAttribute('aria-label'))
    expect(titles).toEqual(['Open Frieren', 'Open Lazarus', 'Open Arcane'])
    expect(screen.queryByRole('button', { name: /^Open series/ })).toBeNull()
  })

  it('moves to the gold line even if the pointer drifts off the cards before letting go', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Frieren', 'Arcane', 'Lazarus']) await addToAnimation(user, title)
    const dataTransfer = { setData: () => {}, effectAllowed: '' }
    drag('Open Lazarus', 'Open Frieren', 90, false)

    // Letting go over the carried cover itself, or the Add item tile, still lands on the line.
    for (const spot of [slot('Open Lazarus'), screen.getByRole('button', { name: 'Add item to Animation' })]) {
      const accepted = !fireEvent.dragOver(spot, { dataTransfer })
      expect(accepted).toBe(true)
    }
    fireEvent.drop(screen.getByRole('button', { name: 'Add item to Animation' }), { dataTransfer })

    const titles = within(screen.getByRole('region', { name: 'Animation' }))
      .getAllByRole('button', { name: /^Open / })
      .map((button) => button.getAttribute('aria-label'))
    expect(titles).toEqual(['Open Frieren', 'Open Lazarus', 'Open Arcane'])
  })

  it('floats back when no gold line is showing', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Frieren', 'Arcane', 'Lazarus']) await addToAnimation(user, title)
    const dataTransfer = { setData: () => {}, effectAllowed: '' }
    fireEvent.dragStart(slot('Open Lazarus'), { dataTransfer })
    const addTile = screen.getByRole('button', { name: 'Add item to Animation' })
    expect(fireEvent.dragOver(addTile, { dataTransfer })).toBe(true)
    fireEvent.drop(addTile, { dataTransfer })

    const titles = within(screen.getByRole('region', { name: 'Animation' }))
      .getAllByRole('button', { name: /^Open / })
      .map((button) => button.getAttribute('aria-label'))
    expect(titles).toEqual(['Open Frieren', 'Open Arcane', 'Open Lazarus'])
  })

  it('splits a card into even thirds: left edge, middle, right edge', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Frieren', 'Arcane', 'Lazarus']) await addToAnimation(user, title)
    drag('Open Lazarus', 'Open Arcane', 32)
    const titles = within(screen.getByRole('region', { name: 'Animation' }))
      .getAllByRole('button', { name: /^Open / })
      .map((button) => button.getAttribute('aria-label'))
    expect(titles).toEqual(['Open Frieren', 'Open Lazarus', 'Open Arcane'])
  })

  it('groups under any sort, though only Custom reorders', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Fairy Tail', 'Fairy Tail Season 2']) await addToAnimation(user, title)
    await user.selectOptions(screen.getByLabelText('Sort Animation'), 'A–Z')
    drag('Open Fairy Tail Season 2', 'Open Fairy Tail', 50)
    expect(screen.getByRole('button', { name: 'Open series Fairy Tail' })).toBeInTheDocument()
  })
})

describe('suggesting a series while adding', () => {
  it('offers the matching series and, when ticked, adds straight into it', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Fairy Tail', 'Frieren']) await addToAnimation(user, title)

    await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
    const form = screen.getByRole('dialog')
    await user.type(within(form).getByLabelText(/^Title/), 'Dandadan')
    expect(within(form).queryByRole('checkbox', { name: /series/ })).toBeNull()
    await user.clear(within(form).getByLabelText(/^Title/))
    await user.type(within(form).getByLabelText(/^Title/), 'Fairy Tail: Final Season')
    const offer = within(form).getByRole('checkbox', { name: 'Add to the “Fairy Tail” series' })
    expect(offer).not.toBeChecked()
    await user.click(offer)
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    expect(screen.getByRole('button', { name: 'Open series Fairy Tail' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open Fairy Tail: Final Season' })).toBeNull()
  })

  it('adds it on its own when the offer is left unticked', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Fairy Tail')
    await addToAnimation(user, 'Fairy Tail: Final Season')
    expect(screen.getByRole('button', { name: 'Open Fairy Tail: Final Season' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^Open series/ })).toBeNull()
  })
})

describe('offering an anime franchise while adding', () => {
  /** A fake AniList that knows Boruto's parent is Naruto, and a Kitsu that knows nothing. */
  function fakeAnimeDatabases() {
    return vi.fn(async (url: string | URL, init?: RequestInit) => {
      if (!String(url).startsWith('https://graphql.anilist.co')) return new Response(JSON.stringify({ data: [] }))
      const { variables } = JSON.parse(String(init?.body)) as { variables: { ids?: number[]; search?: string } }
      const naruto = { id: 2, title: { english: null, romaji: 'NARUTO' }, synonyms: [] }
      const boruto = { id: 1, title: { english: 'Boruto: Naruto Next Generations', romaji: 'BORUTO' }, synonyms: [] }
      if (variables.ids !== undefined) {
        const media = variables.ids.includes(1)
          ? [{ ...boruto, relations: { edges: [{ relationType: 'PARENT', node: naruto }] } }]
          : [{ ...naruto, relations: { edges: [] } }]
        return new Response(JSON.stringify({ data: { Page: { media } } }))
      }
      const found = (variables.search ?? '').toLowerCase().startsWith('boruto')
        ? [{ ...boruto, format: 'TV', countryOfOrigin: 'JP', startDate: { year: 2017 }, coverImage: { extraLarge: null, large: null } }]
        : []
      return new Response(JSON.stringify({ data: { Page: { media: found } } }))
    })
  }

  it('offers Naruto when adding Boruto, found through AniList', async () => {
    vi.stubGlobal('fetch', fakeAnimeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Naruto')

    await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText(/^Title/), 'boruto')
    const suggestions = await within(dialog).findByRole('list', { name: 'Matching titles' })
    await user.click(within(suggestions).getByRole('button', { name: /Boruto/ }))
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Add to the “Naruto” series' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
    expect(screen.getByRole('button', { name: 'Open series Naruto' })).toBeInTheDocument()
  })
})

describe('finding series among what is already on a shelf', () => {
  /** Opens Find series from a shelf's ⋯ menu and waits for the check to finish. */
  async function findSeries(user: User, shelfName: string) {
    await user.click(screen.getByRole('button', { name: `More for ${shelfName}` }))
    await user.click(screen.getByRole('menuitem', { name: 'Find series' }))
    const dialog = screen.getByRole('dialog', { name: `Find series on “${shelfName}”` })
    await within(dialog).findByText(/Found \d+ (series|possible series)|No series found/, {}, { timeout: 3000 })
    return dialog
  }

  /** No database answers, so only titles that start the same count. */
  const offline = () => vi.fn(async () => new Response('', { status: 503 }))

  it("says how many items it couldn't check when AniList can't be reached", async () => {
    vi.stubGlobal('fetch', offline())
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Frieren')
    const dialog = await findSeries(user, 'Animation')
    expect(
      within(dialog).getByText("Couldn't check 1 item (Frieren): AniList was busy or unreachable. Try Find series again in a minute."),
    ).toBeInTheDocument()
  })

  it('suggests loose items that belong together, unticked, and groups only the ticked ones', async () => {
    vi.stubGlobal('fetch', offline())
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Kakegurui', 'Frieren', 'Kakegurui Twin', 'Frieren Season 2']) await addToAnimation(user, title)

    const dialog = await findSeries(user, 'Animation')
    const kakegurui = within(dialog).getByRole('checkbox', { name: /Kakegurui ← Kakegurui Twin/ })
    const frieren = within(dialog).getByRole('checkbox', { name: /Frieren ← Frieren Season 2/ })
    expect(kakegurui).not.toBeChecked()
    expect(frieren).not.toBeChecked()
    expect(within(dialog).getByRole('button', { name: 'Group selected' })).toBeDisabled()

    await user.click(kakegurui)
    await user.click(within(dialog).getByRole('button', { name: 'Group selected' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('button', { name: 'Open series Kakegurui' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open Frieren Season 2' })).toBeInTheDocument()
  })

  it('suggests joining a series that already exists', async () => {
    vi.stubGlobal('fetch', offline())
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Kakegurui', 'Kakegurui Twin', 'Kakegurui xx']) await addToAnimation(user, title)
    drag('Open Kakegurui Twin', 'Open Kakegurui', 50)

    const dialog = await findSeries(user, 'Animation')
    await user.click(within(dialog).getByRole('checkbox', { name: /Kakegurui ← Kakegurui xx/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Group selected' }))
    expect(screen.getByText('3 / 3 watched')).toBeInTheDocument()
  })

  it('finds franchises through AniList too, like Naruto and Boruto', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string | URL, init?: RequestInit) => {
        const { variables } = JSON.parse(String(init?.body ?? '{}')) as { variables?: { ids?: number[]; search?: string } }
        const naruto = { id: 2, title: { english: null, romaji: 'NARUTO' }, synonyms: [] }
        const boruto = { id: 1, title: { english: 'Boruto: Naruto Next Generations', romaji: 'BORUTO' }, synonyms: [] }
        if (variables?.ids !== undefined) {
          const media = variables.ids.map((id) =>
            id === 1
              ? { ...boruto, relations: { edges: [{ relationType: 'PARENT', node: naruto }] } }
              : { ...naruto, relations: { edges: [{ relationType: 'SEQUEL', node: boruto }] } },
          )
          return new Response(JSON.stringify({ data: { Page: { media } } }))
        }
        const search = (variables?.search ?? '').toLowerCase()
        const found = search.startsWith('boruto') ? { id: 1 } : search === 'naruto' ? { id: 2 } : null
        return new Response(JSON.stringify({ data: { Media: found } }))
      }),
    )
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Naruto', 'Boruto: Naruto Next Generations']) await addToAnimation(user, title)
    const dialog = await findSeries(user, 'Animation')
    expect(within(dialog).getByRole('checkbox', { name: /Naruto ← Boruto: Naruto Next Generations/ })).toBeInTheDocument()
  })

  it('says when there is nothing to group, and closing changes nothing', async () => {
    vi.stubGlobal('fetch', offline())
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Frieren', 'Arcane']) await addToAnimation(user, title)
    const dialog = await findSeries(user, 'Animation')
    expect(within(dialog).getByText('No series found')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.getByRole('button', { name: 'Open Frieren' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open Arcane' })).toBeInTheDocument()
  })
})

/** Shows a section's shelf through the sidebar. */
async function goToShelf(user: User, sectionName: string, shelfName: string) {
  const sidebar = screen.getByRole('navigation', { name: 'Library' })
  await user.click(within(sidebar).getByRole('button', { name: sectionName }))
  await user.click(within(sidebar).getByRole('button', { name: new RegExp(`^${shelfName}\\d`) }))
}

async function addTo(user: User, shelfName: string, title: string) {
  await user.click(screen.getByRole('button', { name: `Add item to ${shelfName}` }))
  const dialog = screen.getByRole('dialog')
  await user.type(within(dialog).getByLabelText(/^Title/), title)
  await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
}

/** Chainsaw Man and Reze on Animation as a series, the manga loose on Webcomics & Manga. */
async function chainsawManOnTwoShelves(user: User) {
  for (const title of ['Chainsaw Man', 'Chainsaw Man – The Movie: Reze Arc']) await addToAnimation(user, title)
  await addToSeries(user, 'Chainsaw Man – The Movie: Reze Arc', 'Chainsaw Man')
  await goToShelf(user, 'Read', 'Webcomics & Manga')
  await addTo(user, 'Webcomics & Manga', 'Chainsaw Man')
}

/** From an item's pop-up, links it with something on another shelf. */
async function linkWithAnotherShelf(user: User, title: string, search: string, pick: RegExp) {
  await user.click(screen.getByRole('button', { name: `Open ${title}` }))
  const popUp = screen.getByRole('dialog', { name: title })
  await user.type(within(popUp).getByLabelText('Link with another shelf'), search)
  await user.click(within(popUp).getByRole('button', { name: pick }))
  await user.click(within(popUp).getByRole('button', { name: 'Close' }))
}

describe('one series across shelves', () => {
  it("links the manga with the anime's series; each shelf shows a card, and both open the whole series by shelf", async () => {
    const user = userEvent.setup()
    render(<App />)
    await chainsawManOnTwoShelves(user)
    await linkWithAnotherShelf(user, 'Chainsaw Man', 'chainsaw', /^Chainsaw Man.*Watch › Animation/)

    // The manga stays on its own shelf, now as a series card holding just it.
    await user.click(screen.getByRole('button', { name: 'Open series Chainsaw Man' }))
    const series = screen.getByRole('dialog', { name: 'Series: Chainsaw Man' })
    expect(within(series).getByText('3 entries across 2 shelves.', { exact: false })).toBeInTheDocument()
    expect(within(series).getByRole('heading', { name: 'On Webcomics & Manga' })).toBeInTheDocument()
    expect(within(series).getByRole('heading', { name: 'On Animation' })).toBeInTheDocument()
    expect(within(series).getAllByRole('button', { name: /^Open Chainsaw Man/ })).toHaveLength(3)
    await user.click(within(series).getByRole('button', { name: 'Close' }))

    await goToShelf(user, 'Watch', 'Animation')
    await user.click(screen.getByRole('button', { name: 'Open series Chainsaw Man' }))
    const fromAnime = screen.getByRole('dialog', { name: 'Series: Chainsaw Man' })
    expect(within(fromAnime).getByRole('heading', { name: 'On Webcomics & Manga' })).toBeInTheDocument()
    // The card counts only its own shelf.
    expect(screen.getByText('2 / 2 watched')).toBeInTheDocument()
  })

  it('links two loose items on different shelves, and it is still there after a refresh', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await addToAnimation(user, 'BanG Dream!')
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    await addTo(user, 'Webcomics & Manga', 'BanG Dream! Star Beat')
    await linkWithAnotherShelf(user, 'BanG Dream! Star Beat', 'bang', /^BanG Dream!.*Watch › Animation/)
    unmount()

    render(<App />)
    await goToShelf(user, 'Watch', 'Animation')
    await user.click(screen.getByRole('button', { name: 'Open series BanG Dream!' }))
    const series = screen.getByRole('dialog', { name: 'Series: BanG Dream!' })
    expect(within(series).getByRole('button', { name: 'Open BanG Dream! Star Beat' })).toBeInTheDocument()
  })

  it('taking the manga back out leaves the anime as it was', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Frieren')
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    await addTo(user, 'Webcomics & Manga', 'Frieren')
    await linkWithAnotherShelf(user, 'Frieren', 'frieren', /^Frieren.*Watch › Animation/)

    await user.click(screen.getByRole('button', { name: 'Open series Frieren' }))
    const series = screen.getByRole('dialog', { name: 'Series: Frieren' })
    const [manga] = within(series).getAllByRole('button', { name: 'Take Frieren out of the series' })
    await user.click(manga)

    expect(screen.getByRole('button', { name: 'Open Frieren' })).toBeInTheDocument()
    await goToShelf(user, 'Watch', 'Animation')
    expect(screen.getByRole('button', { name: 'Open Frieren' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Open series Frieren' })).toBeNull()
  })
})

describe('stories across shelves found through AniList', () => {
  type FakeMedia = { id: number; title: { english: string; romaji: null }; synonyms: string[] }
  const node = (id: number, english: string): FakeMedia => ({ id, title: { english, romaji: null }, synonyms: [] })
  const ANIME = node(10, 'Chainsaw Man')
  const MANGA = node(11, 'Chainsaw Man')
  const REZE = node(12, 'Chainsaw Man – The Movie: Reze Arc')
  const FRIEREN = node(13, "Frieren: Beyond Journey's End")
  const NOVEL = node(20, 'Female General and Eldest Princess')
  const MANHUA = node(21, 'Female General and Eldest Princess')
  /** A web novel AniList only has as its manhua, under the novel's title (like Mo Dao Zu Shi). */
  const MDZS_MANHUA = { ...node(22, 'Grandmaster of Demonic Cultivation: Mo Dao Zu Shi'), synonyms: ['The Grandmaster of Demonic Cultivation'] }
  const MDZS_DONGHUA = node(23, 'Mo Dao Zu Shi')
  const LINKS: Record<number, { relationType: string; node: ReturnType<typeof node> }[]> = {
    10: [
      { relationType: 'SOURCE', node: MANGA },
      { relationType: 'SEQUEL', node: REZE },
    ],
    11: [{ relationType: 'ADAPTATION', node: ANIME }],
    12: [{ relationType: 'PREQUEL', node: ANIME }],
    13: [],
    20: [{ relationType: 'ADAPTATION', node: MANHUA }],
    21: [{ relationType: 'SOURCE', node: NOVEL }],
    22: [{ relationType: 'ADAPTATION', node: MDZS_DONGHUA }],
    23: [{ relationType: 'SOURCE', node: MDZS_MANHUA }],
  }
  const ALL = [ANIME, MANGA, REZE, FRIEREN, NOVEL, MANHUA, MDZS_MANHUA, MDZS_DONGHUA]
  const FORMAT: Record<number, string> = { 11: 'MANGA', 20: 'NOVEL', 21: 'MANGA', 22: 'MANGA' }

  /** A fake AniList that knows these, an Open Library that knows the web novel and Crier's War, and nothing else. */
  function fakeDatabases() {
    return vi.fn(async (url: string | URL, init?: RequestInit) => {
      const address = String(url)
      if (address.startsWith('https://openlibrary.org/search.json')) {
        const query = new URL(address).searchParams.get('q')?.toLowerCase() ?? ''
        const docs = [
          { key: '/works/OL1W', title: 'Female General and Eldest Princess 1' },
          { key: '/works/OL2W', title: "Crier's War" },
          { key: '/works/OL3W', title: 'The Grandmaster of Demonic Cultivation Light Novel 01' },
        ].filter((doc) => doc.title.toLowerCase().startsWith(query))
        return new Response(JSON.stringify({ docs }))
      }
      if (!address.startsWith('https://graphql.anilist.co')) return new Response('', { status: 404 })
      const { query, variables } = JSON.parse(String(init?.body)) as {
        query: string
        variables: { ids?: number[]; search?: string; type?: string; format?: string; perPage?: number }
      }
      // Finding one entry by title, as for something already on a shelf.
      if (query.includes('Media(search')) {
        const pool = variables.type === 'ANIME' ? [ANIME, REZE, FRIEREN] : [MANGA, NOVEL, MANHUA]
        const one = pool.find((each) => each.title.english.toLowerCase() === (variables.search ?? '').toLowerCase())
        return new Response(JSON.stringify({ data: { Media: one ?? null } }))
      }
      if (variables.ids !== undefined) {
        const media = ALL.filter((each) => variables.ids?.includes(each.id)).map((each) => ({
          ...each,
          relations: { edges: LINKS[each.id] },
        }))
        return new Response(JSON.stringify({ data: { Page: { media } } }))
      }
      const search = (variables.search ?? '').toLowerCase()
      const named = (each: ReturnType<typeof node>) =>
        [each.title.english, ...each.synonyms].some((name) => name.toLowerCase().includes(search))
      const media = (variables.type === 'ANIME' ? [ANIME, REZE, FRIEREN] : [NOVEL, MANHUA, MANGA, MDZS_MANHUA])
        .filter(named)
        .map((each) => ({ ...each, format: FORMAT[each.id] }))
      const found = media.map((each) => ({
        ...each,
        countryOfOrigin: 'JP',
        startDate: { year: 2022 },
        coverImage: { extraLarge: null, large: null },
      }))
      return new Response(JSON.stringify({ data: { Page: { media: found } } }))
    })
  }

  /** Opens the add form on a shelf already showing, picks a suggestion, and returns the form. */
  async function pickWhileAdding(user: User, shelfName: string, typed: string, pick: RegExp) {
    await user.click(screen.getByRole('button', { name: `Add item to ${shelfName}` }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText(/^Title/), typed)
    const suggestions = await within(dialog).findByRole('list', { name: 'Matching titles' })
    await user.click(within(suggestions).getByRole('button', { name: pick }))
    return dialog
  }

  it('offers the manga on another shelf when adding its anime, and links them', async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    await addTo(user, 'Webcomics & Manga', 'Chainsaw Man')
    await goToShelf(user, 'Watch', 'Animation')

    const dialog = await pickWhileAdding(user, 'Animation', 'chainsaw', /^Chainsaw Man(?!.*Reze)/)
    const offer = await within(dialog).findByRole('checkbox', { name: 'Link with “Chainsaw Man” on Webcomics & Manga' })
    expect(offer).not.toBeChecked()
    await user.click(offer)
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

    await user.click(screen.getByRole('button', { name: 'Open series Chainsaw Man' }))
    const series = screen.getByRole('dialog', { name: 'Series: Chainsaw Man' })
    expect(within(series).getByRole('heading', { name: 'On Webcomics & Manga' })).toBeInTheDocument()
  })

  it('offers both the series on this shelf and the story on another, and ticking both joins all three', async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Chainsaw Man')
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    await addTo(user, 'Webcomics & Manga', 'Chainsaw Man')
    await goToShelf(user, 'Watch', 'Animation')

    const dialog = await pickWhileAdding(user, 'Animation', 'chainsaw man – the', /Reze/)
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Add to the “Chainsaw Man” series' }))
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Link with “Chainsaw Man” on Webcomics & Manga' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

    await user.click(screen.getByRole('button', { name: 'Open series Chainsaw Man' }))
    const series = screen.getByRole('dialog', { name: 'Series: Chainsaw Man' })
    expect(within(series).getByText('3 entries across 2 shelves.', { exact: false })).toBeInTheDocument()
  })

  it("finds a web novel's manhua through AniList when adding to Novels", async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    await addTo(user, 'Webcomics & Manga', 'Female General and Eldest Princess')
    await goToShelf(user, 'Read', 'Novels')

    const dialog = await pickWhileAdding(user, 'Novels', 'female general', /^Female General.*Book/)
    expect(
      await within(dialog).findByRole('checkbox', {
        name: 'Link with “Female General and Eldest Princess” on Webcomics & Manga',
      }),
    ).toBeInTheDocument()
  })

  it('finds a web novel AniList only knows as a manhua, through that manhua', async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Mo Dao Zu Shi')
    await goToShelf(user, 'Read', 'Novels')

    const dialog = await pickWhileAdding(user, 'Novels', 'the grandmaster', /^The Grandmaster.*Book/)
    expect(
      await within(dialog).findByRole('checkbox', { name: 'Link with “Mo Dao Zu Shi” on Animation' }),
    ).toBeInTheDocument()
  })

  /** Opens Find series from a shelf's ⋯ menu and waits for the check to finish. */
  async function findSeriesOn(user: User, shelfName: string) {
    await user.click(screen.getByRole('button', { name: `More for ${shelfName}` }))
    await user.click(screen.getByRole('menuitem', { name: 'Find series' }))
    const dialog = screen.getByRole('dialog', { name: `Find series on “${shelfName}”` })
    await within(dialog).findByText(/Found \d+ (series|possible series)|No series found/, {}, { timeout: 3000 })
    return dialog
  }

  it('Find series suggests linking an anime with its manga on another shelf, unticked, and links it', async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    await addTo(user, 'Webcomics & Manga', 'Chainsaw Man')
    await goToShelf(user, 'Watch', 'Animation')
    await addToAnimation(user, 'Chainsaw Man')

    const dialog = await findSeriesOn(user, 'Animation')
    const link = within(dialog).getByRole('checkbox', { name: /Chainsaw Man ↔ Chainsaw Man \(Webcomics & Manga\)/ })
    expect(link).not.toBeChecked()
    await user.click(link)
    await user.click(within(dialog).getByRole('button', { name: 'Group selected' }))

    await user.click(screen.getByRole('button', { name: 'Open series Chainsaw Man' }))
    const series = screen.getByRole('dialog', { name: 'Series: Chainsaw Man' })
    expect(within(series).getByRole('heading', { name: 'On Webcomics & Manga' })).toBeInTheDocument()
  })

  it('Find series links a whole series on this shelf with its story elsewhere', async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    await addTo(user, 'Webcomics & Manga', 'Chainsaw Man')
    await goToShelf(user, 'Watch', 'Animation')
    for (const title of ['Chainsaw Man', 'Chainsaw Man – The Movie: Reze Arc']) await addToAnimation(user, title)
    await addToSeries(user, 'Chainsaw Man – The Movie: Reze Arc', 'Chainsaw Man')

    const dialog = await findSeriesOn(user, 'Animation')
    await user.click(within(dialog).getByRole('checkbox', { name: /Chainsaw Man ↔ Chainsaw Man \(Webcomics & Manga\)/ }))
    await user.click(within(dialog).getByRole('button', { name: 'Group selected' }))

    await user.click(screen.getByRole('button', { name: 'Open series Chainsaw Man' }))
    const series = screen.getByRole('dialog', { name: 'Series: Chainsaw Man' })
    expect(within(series).getByText('3 entries across 2 shelves.', { exact: false })).toBeInTheDocument()
  })

  it('remembers the AniList entry of something added from a suggestion, so Find series needs no title lookup for it', async () => {
    const databases = fakeDatabases()
    vi.stubGlobal('fetch', databases)
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    await addTo(user, 'Webcomics & Manga', 'Chainsaw Man')
    await goToShelf(user, 'Watch', 'Animation')
    const form = await pickWhileAdding(user, 'Animation', 'chainsaw', /^Chainsaw Man(?!.*Reze)/)
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    databases.mockClear()
    const dialog = await findSeriesOn(user, 'Animation')
    expect(within(dialog).getByRole('checkbox', { name: /Chainsaw Man ↔ Chainsaw Man \(Webcomics & Manga\)/ })).toBeInTheDocument()
    const titleLookups = databases.mock.calls.filter(([, init]) => String(init?.body).includes('search'))
    expect(titleLookups).toHaveLength(0)
  })

  it('Find series remembers the AniList entries it found, even looking titles up one at a time', async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Chainsaw Man')
    const dialog = await findSeriesOn(user, 'Animation')
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))

    const saved = JSON.parse(localStorage.getItem('art-library') ?? '{}') as {
      sections: { shelves: { name: string; items: { title: string; aniListId?: number }[] }[] }[]
    }
    const animation = saved.sections.flatMap((section) => section.shelves).find((shelf) => shelf.name === 'Animation')
    expect(animation?.items.map((item) => item.aniListId)).toEqual([10])
  })

  it("Find series doesn't suggest a link that's already made", async () => {
    vi.stubGlobal('fetch', fakeDatabases())
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    await addTo(user, 'Webcomics & Manga', 'Chainsaw Man')
    await goToShelf(user, 'Watch', 'Animation')
    await addToAnimation(user, 'Chainsaw Man')
    await linkWithAnotherShelf(user, 'Chainsaw Man', 'chainsaw', /^Chainsaw Man.*Read › Webcomics & Manga/)

    const dialog = await findSeriesOn(user, 'Animation')
    expect(within(dialog).getByText('No series found')).toBeInTheDocument()
  })

  it('offers no link for something with nothing related on other shelves', async () => {
    const databases = fakeDatabases()
    vi.stubGlobal('fetch', databases)
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Read', 'Webcomics & Manga')
    await addTo(user, 'Webcomics & Manga', 'Chainsaw Man')
    await goToShelf(user, 'Watch', 'Animation')

    const dialog = await pickWhileAdding(user, 'Animation', 'frieren', /^Frieren/)
    // Waits until AniList has been asked about Frieren's links.
    await waitFor(() =>
      expect(databases.mock.calls.some(([, init]) => String(init?.body).includes('"ids":[13]'))).toBe(true),
    )
    expect(within(dialog).queryByRole('checkbox', { name: /^Link with/ })).toBeNull()
  })
})
