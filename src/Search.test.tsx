import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import App from './App'

type User = ReturnType<typeof userEvent.setup>

/** Adds an item from the Animation shelf, which opens first. */
async function addToAnimation(user: User, title: string) {
  await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
  const dialog = screen.getByRole('dialog')
  await user.type(within(dialog).getByLabelText(/^Title/), title)
  await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
}

/** The place on the shelf of the card with this button. */
const slotOf = (name: string) => screen.getByRole('button', { name }).closest('li')

async function search(user: User, text: string) {
  await user.keyboard('/')
  const box = screen.getByRole('dialog', { name: 'Search your library' })
  await user.type(within(box).getByLabelText('Search your library'), text)
  return box
}

describe('searching the library', () => {
  it('opens with /, finds part of a title, and Enter takes you to its cover, glowing, without a pop-up', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Frieren')
    const box = await search(user, 'fri')
    const result = within(box).getByRole('button', { name: /^Frieren/ })
    expect(result).toHaveTextContent('Watch › Animation')
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('dialog', { name: 'Search your library' })).toBeNull()
    expect(screen.queryByRole('dialog', { name: 'Frieren' })).toBeNull()
    expect(slotOf('Open Frieren')).toHaveClass('just-found')
  })

  it('lands on the series card when what was found is inside a series', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Kakegurui', 'Kakegurui Twin']) await addToAnimation(user, title)
    await user.click(screen.getByRole('button', { name: 'Open Kakegurui Twin' }))
    const popUp = screen.getByRole('dialog', { name: 'Kakegurui Twin' })
    await user.selectOptions(within(popUp).getByLabelText('Add to series'), 'Kakegurui')
    await user.click(within(popUp).getByRole('button', { name: 'Close' }))

    const box = await search(user, 'twin')
    await user.click(within(box).getByRole('button', { name: /^Kakegurui Twin/ }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(slotOf('Open series Kakegurui')).toHaveClass('just-found')
  })

  it("shows a found item even when its shelf's filter was hiding it", async () => {
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Arcane')
    const filter = screen.getByRole('group', { name: 'Show on Animation' })
    // Picks whichever status filter hides Arcane.
    await user.click(within(filter).getByRole('button', { name: 'Watched' }))
    if (screen.queryByRole('button', { name: 'Open Arcane' })) {
      await user.click(within(filter).getByRole('button', { name: 'To watch' }))
    }
    expect(screen.queryByRole('button', { name: 'Open Arcane' })).toBeNull()

    const box = await search(user, 'arc')
    await user.click(within(box).getByRole('button', { name: /^Arcane/ }))
    expect(slotOf('Open Arcane')).toHaveClass('just-found')
    expect(within(filter).getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it("opens an artist's page", async () => {
    const user = userEvent.setup()
    render(<App />)
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    await user.click(within(sidebar).getByRole('button', { name: 'Art' }))
    await user.click(screen.getByRole('button', { name: 'Add item to Artists' }))
    const dialog = screen.getByRole('dialog')
    await user.type(within(dialog).getByLabelText('Name'), 'Kim Jung Gi')
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
    await user.click(within(sidebar).getByRole('button', { name: 'Watch' }))

    const box = await search(user, 'jung')
    await user.click(within(box).getByRole('button', { name: /^Kim Jung Gi/ }))
    expect(screen.getByRole('heading', { name: 'Kim Jung Gi' })).toBeInTheDocument()
  })

  it('opens from the sidebar, closes with Escape, and ignores / typed in a box', async () => {
    const user = userEvent.setup()
    render(<App />)
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    await user.click(within(sidebar).getByRole('button', { name: '🔍 Search' }))
    expect(screen.getByRole('dialog', { name: 'Search your library' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Search your library' })).toBeNull()

    await user.click(within(sidebar).getByRole('button', { name: '+ New shelf' }))
    await user.type(within(sidebar).getByLabelText('New shelf name'), 'Films/TV')
    expect(screen.queryByRole('dialog', { name: 'Search your library' })).toBeNull()
    expect(within(sidebar).getByLabelText('New shelf name')).toHaveValue('Films/TV')
  })

  it('says when nothing matches', async () => {
    const user = userEvent.setup()
    render(<App />)
    const box = await search(user, 'zzz')
    expect(within(box).getByText('Nothing matches “zzz”.')).toBeInTheDocument()
  })

  it("finds an item by a word in its note, saying where it matched", async () => {
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Frieren')
    await user.click(screen.getByRole('button', { name: 'Open Frieren' }))
    const item = screen.getByRole('dialog', { name: 'Frieren' })
    await user.type(within(item).getByLabelText('My notes'), 'Rewatch the festival episode')
    await user.click(within(item).getByRole('button', { name: 'Close' }))

    const box = await search(user, 'festival')
    expect(within(box).getByRole('button', { name: /^Frieren/ })).toHaveTextContent(
      'Note: “Rewatch the festival episode”',
    )
  })
})
