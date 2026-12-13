import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

const FRIEREN = 'An elf mage outlives her party and sets out to understand people.'

/** A fake AniList that finds Frieren and knows what it's about; Kitsu finds nothing. */
function fakeAniList() {
  return vi.fn(async (url: string | URL, init?: RequestInit) => {
    if (String(url).startsWith('https://graphql.anilist.co')) {
      const body = String(init?.body)
      if (body.includes('description')) {
        return new Response(JSON.stringify({ data: { Media: { description: FRIEREN } } }))
      }
      return new Response(
        JSON.stringify({
          data: {
            Page: {
              media: [
                {
                  id: 154587,
                  title: { english: 'Frieren', romaji: 'Sousou no Frieren' },
                  format: 'TV',
                  countryOfOrigin: 'JP',
                  startDate: { year: 2023 },
                  coverImage: { extraLarge: null, large: null },
                },
              ],
            },
          },
        }),
      )
    }
    return new Response(JSON.stringify({ data: [] }))
  })
}

describe('what a title is about', () => {
  it('shows a summary in the add form once a suggestion is picked, kept behind About afterwards', async () => {
    vi.stubGlobal('fetch', fakeAniList())
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
    const form = screen.getByRole('dialog')
    await user.type(within(form).getByLabelText('Title'), 'Frieren')
    expect(within(form).queryByText(FRIEREN)).toBeNull()
    await user.click(await within(form).findByRole('button', { name: /^Frieren/ }))
    expect(await within(form).findByText(FRIEREN)).toBeInTheDocument()
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    await user.click(screen.getByRole('button', { name: 'Open Frieren' }))
    const popUp = screen.getByRole('dialog', { name: 'Frieren' })
    expect(within(popUp).queryByText(FRIEREN)).toBeNull()
    await user.click(within(popUp).getByRole('button', { name: 'About' }))
    expect(within(popUp).getByText(FRIEREN)).toBeInTheDocument()
    expect(within(popUp).getByText(/AniList/)).toBeInTheDocument()
    await user.click(within(popUp).getByRole('button', { name: 'About' }))
    expect(within(popUp).queryByText(FRIEREN)).toBeNull()
  })

  it('looks up a summary for an item added before, the first time About is opened', async () => {
    const fetchSpy = fakeAniList()
    vi.stubGlobal('fetch', fetchSpy)
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
    const form = screen.getByRole('dialog')
    await user.type(within(form).getByLabelText('Title'), 'Frieren')
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))

    await user.click(screen.getByRole('button', { name: 'Open Frieren' }))
    let popUp = screen.getByRole('dialog', { name: 'Frieren' })
    await user.click(within(popUp).getByRole('button', { name: 'About' }))
    expect(await within(popUp).findByText(FRIEREN)).toBeInTheDocument()
    await user.click(within(popUp).getByRole('button', { name: 'Close' }))

    // Remembered: opening it again doesn't ask the database.
    fetchSpy.mockClear()
    await user.click(screen.getByRole('button', { name: 'Open Frieren' }))
    popUp = screen.getByRole('dialog', { name: 'Frieren' })
    await user.click(within(popUp).getByRole('button', { name: 'About' }))
    expect(within(popUp).getByText(FRIEREN)).toBeInTheDocument()
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('says so when no summary can be found', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { Page: { media: [] } } }))))
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
    const form = screen.getByRole('dialog')
    await user.type(within(form).getByLabelText('Title'), 'My own short film')
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))
    await user.click(screen.getByRole('button', { name: 'Open My own short film' }))
    const popUp = screen.getByRole('dialog', { name: 'My own short film' })
    await user.click(within(popUp).getByRole('button', { name: 'About' }))
    expect(await within(popUp).findByText('No summary found.')).toBeInTheDocument()
  })
})

describe('your own summary', () => {
  it('lets you write one when none is found, shows it as yours, and records it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: { Page: { media: [] } } }))))
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
    const form = screen.getByRole('dialog')
    await user.type(within(form).getByLabelText('Title'), 'My own short film')
    await user.click(within(form).getByRole('button', { name: 'Add to shelf' }))
    await user.click(screen.getByRole('button', { name: 'Open My own short film' }))
    const popUp = screen.getByRole('dialog', { name: 'My own short film' })
    await user.click(within(popUp).getByRole('button', { name: 'About' }))
    await user.click(await within(popUp).findByRole('button', { name: 'Write one' }))
    await user.type(within(popUp).getByLabelText('Summary'), 'A film I made in school.')
    await user.click(within(popUp).getByRole('button', { name: 'Save summary' }))

    expect(within(popUp).getByText('A film I made in school.')).toBeInTheDocument()
    expect(within(popUp).getByText('Written by you')).toBeInTheDocument()
    expect(within(popUp).getByRole('button', { name: 'Edit summary' })).toBeInTheDocument()

    await user.click(within(popUp).getByRole('button', { name: 'Close' }))
    await user.click(screen.getByRole('button', { name: 'History' }))
    expect(screen.getByText('Wrote a summary for “My own short film”')).toBeInTheDocument()
  })

  it('says when a picked suggestion has no summary', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string | URL, init?: RequestInit) => {
        if (String(init?.body).includes('description')) {
          return new Response(JSON.stringify({ data: { Media: { description: null } } }))
        }
        return fakeAniList()(url, init)
      }),
    )
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
    const form = screen.getByRole('dialog')
    await user.type(within(form).getByLabelText('Title'), 'Frieren')
    await user.click(await within(form).findByRole('button', { name: /^Frieren/ }))
    expect(await within(form).findByText('No summary found.')).toBeInTheDocument()
  })
})
