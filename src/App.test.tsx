import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { dragOverAt } from './testDrag'
import { createBackupFile } from './backup'
import { STORAGE_KEY, loadLibrary } from './storage'

type User = ReturnType<typeof userEvent.setup>

/** Which section each starter shelf belongs to, for turning the magic circle. */
const SECTION_OF_SHELF: Record<string, string> = {
  Animation: 'Watch',
  'Live action': 'Watch',
  Novels: 'Read',
  'Webcomics & Manga': 'Read',
  'AAA games': 'Games',
  'Indie games': 'Games',
  Artists: 'Art',
  'Art books': 'Art',
  Tutorials: 'Art',
  Websites: 'Art',
}

/**
 * Picks a shelf in the sidebar, like clicking its name on the right. The
 * magic circle only lists one section's shelves, so it turns to it first.
 */
async function goToShelf(user: User, shelfName: string) {
  const sidebar = screen.getByRole('navigation', { name: 'Library' })
  const shelfButton = () =>
    within(sidebar).queryByRole('button', { name: new RegExp(`^${shelfName}\\d`) })
  if (shelfButton() === null) {
    await user.click(within(sidebar).getByRole('button', { name: SECTION_OF_SHELF[shelfName] }))
  }
  await user.click(shelfButton() as HTMLElement)
}

async function openAddDialog(user: User, shelfName: string) {
  // Shelves inside an artist page are already on screen; others are picked first.
  if (screen.queryByRole('button', { name: `Add item to ${shelfName}` }) === null) {
    await goToShelf(user, shelfName)
  }
  await user.click(screen.getByRole('button', { name: `Add item to ${shelfName}` }))
  return screen.getByRole('dialog')
}

async function addItem(user: User, shelfName: string, title: string, coverUrl = '') {
  const dialog = await openAddDialog(user, shelfName)
  await user.type(within(dialog).getByLabelText(/^(Title|Name)/), title)
  if (coverUrl !== '') {
    await user.type(within(dialog).getByLabelText(/(Cover image|Picture) link/), coverUrl)
  }
  await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
}

describe('App', () => {
  it('starts on the first shelf, with every section around the magic circle', () => {
    render(<App />)
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    for (const section of ['Watch', 'Read', 'Games', 'Art']) {
      expect(within(sidebar).getByRole('button', { name: section })).toBeInTheDocument()
    }
    expect(within(sidebar).getByRole('button', { name: /^Animation\d/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('heading', { name: 'Animation' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Live action' })).toBeNull()
  })

  it('shows only the shelf picked in the sidebar, and Favourites from it', async () => {
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Novels')
    expect(screen.getByRole('heading', { name: 'Novels' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Animation' })).toBeNull()

    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    await user.click(within(sidebar).getByRole('button', { name: 'Favourites' }))
    expect(screen.getByRole('heading', { name: '♥ Favourites' })).toBeInTheDocument()
  })

  describe('personal notes', () => {
    it('keeps a note written in the pop-up after closing and reloading', async () => {
      const user = userEvent.setup()
      const { unmount } = render(<App />)
      await addItem(user, 'Animation', 'Goodbye Lara')
      await user.click(screen.getByRole('button', { name: 'Open Goodbye Lara' }))
      let dialog = screen.getByRole('dialog', { name: 'Goodbye Lara' })
      await user.type(
        within(dialog).getByLabelText('My notes'),
        'Cried at the ending. Rewatch the festival episode.',
      )
      expect(within(dialog).getByText(/Saved/)).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Close' }))

      unmount()
      render(<App />)
      await user.click(screen.getByRole('button', { name: 'Open Goodbye Lara' }))
      dialog = screen.getByRole('dialog', { name: 'Goodbye Lara' })
      expect(within(dialog).getByLabelText('My notes')).toHaveValue(
        'Cried at the ending. Rewatch the festival episode.',
      )
      expect(within(dialog).getByText(/Last edited/)).toBeInTheDocument()
    })

    it('can write a note while adding, which is there when the item is opened', async () => {
      const user = userEvent.setup()
      render(<App />)
      const addDialog = await openAddDialog(user, 'Animation')
      expect(within(addDialog).queryByLabelText('My notes')).toBeNull()
      await user.type(within(addDialog).getByLabelText('Title'), 'Goodbye Lara')
      await user.click(within(addDialog).getByRole('button', { name: '+ Add a note' }))
      await user.type(within(addDialog).getByLabelText('My notes'), 'Finished it today, so good')
      await user.click(within(addDialog).getByRole('button', { name: 'Add to shelf' }))

      await user.click(screen.getByRole('button', { name: 'Open Goodbye Lara' }))
      const dialog = screen.getByRole('dialog', { name: 'Goodbye Lara' })
      expect(within(dialog).getByLabelText('My notes')).toHaveValue('Finished it today, so good')
      expect(within(dialog).getByText(/Last edited/)).toBeInTheDocument()
    })

    it('renames an item from its pop-up, keeping its rating and notes', async () => {
      const user = userEvent.setup()
      const { unmount } = render(<App />)
      const addDialog = await openAddDialog(user, 'Animation')
      await user.type(within(addDialog).getByLabelText('Title'), "Frieren: Beyond Journey's End")
      await user.click(within(addDialog).getByRole('radio', { name: '5 stars' }))
      await user.click(within(addDialog).getByRole('button', { name: '+ Add a note' }))
      await user.type(within(addDialog).getByLabelText('My notes'), 'Fern!')
      await user.click(within(addDialog).getByRole('button', { name: 'Add to shelf' }))

      await user.click(screen.getByRole('button', { name: "Open Frieren: Beyond Journey's End" }))
      let dialog = screen.getByRole('dialog', { name: "Frieren: Beyond Journey's End" })
      await user.click(within(dialog).getByRole('button', { name: /^Rename title/ }))
      const input = within(dialog).getByLabelText('New title name')
      await user.clear(input)
      await user.type(input, 'Frieren{Enter}')
      expect(within(dialog).getByRole('heading', { name: 'Frieren' })).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Close' }))
      expect(screen.getByRole('button', { name: 'Open Frieren' })).toBeInTheDocument()

      unmount()
      render(<App />)
      await user.click(screen.getByRole('button', { name: 'Open Frieren' }))
      dialog = screen.getByRole('dialog', { name: 'Frieren' })
      expect(within(dialog).getByLabelText('My notes')).toHaveValue('Fern!')
      expect(within(dialog).getByText('5 / 5')).toBeInTheDocument()
    })

    it('keeps the old title if the new one is left empty', async () => {
      const user = userEvent.setup()
      render(<App />)
      await addItem(user, 'Animation', 'Arcane')
      await user.click(screen.getByRole('button', { name: 'Open Arcane' }))
      const dialog = screen.getByRole('dialog', { name: 'Arcane' })
      await user.click(within(dialog).getByRole('button', { name: /^Rename title/ }))
      await user.clear(within(dialog).getByLabelText('New title name'))
      await user.keyboard('{Enter}')
      expect(within(dialog).getByRole('heading', { name: 'Arcane' })).toBeInTheDocument()
    })

    it('cancels a title edit with Esc without closing the pop-up', async () => {
      const user = userEvent.setup()
      render(<App />)
      await addItem(user, 'Animation', 'Arcane')
      await user.click(screen.getByRole('button', { name: 'Open Arcane' }))
      const dialog = screen.getByRole('dialog', { name: 'Arcane' })
      await user.click(within(dialog).getByRole('button', { name: /^Rename title/ }))
      await user.type(within(dialog).getByLabelText('New title name'), ' Season 2{Escape}')
      expect(screen.getByRole('dialog', { name: 'Arcane' })).toBeInTheDocument()
      expect(within(dialog).getByRole('heading', { name: 'Arcane' })).toBeInTheDocument()
    })

    it('lets unfinished items have notes too, and starts empty', async () => {
      const user = userEvent.setup()
      render(<App />)
      const addDialog = await openAddDialog(user, 'Animation')
      await user.type(within(addDialog).getByLabelText('Title'), 'Frieren')
      await user.selectOptions(within(addDialog).getByLabelText('Status'), 'To watch')
      await user.click(within(addDialog).getByRole('button', { name: 'Add to shelf' }))

      await user.click(screen.getByRole('button', { name: 'Open Frieren' }))
      const dialog = screen.getByRole('dialog', { name: 'Frieren' })
      const notes = within(dialog).getByLabelText('My notes')
      expect(notes).toHaveValue('')
      expect(within(dialog).queryByText(/Last edited/)).toBeNull()
      await user.type(notes, 'A friend said it gets good after episode 3')
      expect(notes).toHaveValue('A friend said it gets good after episode 3')
    })
  })

  describe('backing up and restoring', () => {
    afterEach(() => vi.restoreAllMocks())

    it('saves a backup file named after today', async () => {
      const user = userEvent.setup()
      const createObjectURL = vi.fn(() => 'blob:backup')
      URL.createObjectURL = createObjectURL
      URL.revokeObjectURL = vi.fn()
      const clicked: string[] = []
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        clicked.push(this.download)
      })
      render(<App />)
      await user.click(screen.getByRole('button', { name: 'Back up library' }))
      expect(createObjectURL).toHaveBeenCalledTimes(1)
      expect(clicked[0]).toMatch(/^my-library-backup-\d{4}-\d{2}-\d{2}\.json$/)
    })

    it('brings back a deleted item and its note from a backup', async () => {
      const user = userEvent.setup()
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      const { unmount } = render(<App />)
      const addDialog = await openAddDialog(user, 'Animation')
      await user.type(within(addDialog).getByLabelText('Title'), 'Goodbye Lara')
      await user.click(within(addDialog).getByRole('button', { name: '+ Add a note' }))
      await user.type(within(addDialog).getByLabelText('My notes'), 'Cried at the ending')
      await user.click(within(addDialog).getByRole('button', { name: 'Add to shelf' }))
      const backupText = createBackupFile(loadLibrary().library)

      await user.click(screen.getByRole('button', { name: 'Delete Goodbye Lara' }))
      unmount()
      render(<App />)
      expect(screen.queryByRole('button', { name: 'Open Goodbye Lara' })).toBeNull()

      const file = new File([backupText], 'my-library-backup.json', { type: 'application/json' })
      await user.upload(screen.getByLabelText('Restore from backup'), file)
      await user.click(await screen.findByRole('button', { name: 'Open Goodbye Lara' }))
      expect(
        within(screen.getByRole('dialog', { name: 'Goodbye Lara' })).getByLabelText('My notes'),
      ).toHaveValue('Cried at the ending')
    })

    it('leaves the library alone when the file is not a backup', async () => {
      const user = userEvent.setup()
      render(<App />)
      await addItem(user, 'Animation', 'Frieren')
      const file = new File(['just some text'], 'notes.json', { type: 'application/json' })
      await user.upload(screen.getByLabelText('Restore from backup'), file)
      expect(await screen.findByText(/isn't a library backup/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Open Frieren' })).toBeInTheDocument()
    })
  })

  it('adds a watched anime with its cover, and keeps it after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await addItem(user, 'Animation', 'Frieren', 'https://example.com/frieren.jpg')

    const shelf = screen.getByRole('region', { name: 'Animation' })
    expect(within(shelf).getByAltText('Cover of Frieren')).toHaveAttribute(
      'src',
      'https://example.com/frieren.jpg',
    )
    expect(within(shelf).queryByText('To watch', { selector: '.planned-tag' })).not.toBeInTheDocument()

    unmount()
    render(<App />)
    expect(screen.getByAltText('Cover of Frieren')).toBeInTheDocument()
  })

  it("only offers the types that belong on the shelf", async () => {
    const user = userEvent.setup()
    render(<App />)
    const dialog = await openAddDialog(user, 'Animation')
    const options = within(within(dialog).getByLabelText('Type')).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Anime',
      'Anime movie',
      'Animated show',
      'Animated short',
    ])
  })

  it('has no type choice on a shelf with a single kind of item', async () => {
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Art books')
    const dialog = await openAddDialog(user, 'Art books')
    expect(within(dialog).queryByLabelText('Type')).not.toBeInTheDocument()
    expect(within(dialog).getByLabelText('Status')).toBeInTheDocument()
  })

  it('filters a shelf by status and remembers the choice after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await addItem(user, 'Animation', 'Goodbye Lara')
    const dialog = await openAddDialog(user, 'Animation')
    await user.type(within(dialog).getByLabelText('Title'), 'Frieren')
    await user.selectOptions(within(dialog).getByLabelText('Status'), 'To watch')
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

    const filter = screen.getByRole('group', { name: 'Show on Animation' })
    await user.click(within(filter).getByRole('button', { name: 'To watch' }))
    expect(screen.getByRole('button', { name: 'Delete Frieren' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete Goodbye Lara' })).not.toBeInTheDocument()

    unmount()
    render(<App />)
    expect(
      within(screen.getByRole('group', { name: 'Show on Animation' })).getByRole('button', {
        name: 'To watch',
      }),
    ).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('button', { name: 'Delete Goodbye Lara' })).not.toBeInTheDocument()
  })

  it('says so when a filter hides everything on a shelf', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addItem(user, 'Animation', 'Goodbye Lara')
    const filter = screen.getByRole('group', { name: 'Show on Animation' })
    await user.click(within(filter).getByRole('button', { name: 'To watch' }))
    expect(screen.getByText(/Nothing marked “To watch”/)).toBeInTheDocument()
  })

  it('has no filter on artist shelves', async () => {
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Artists')
    expect(screen.queryByRole('group', { name: 'Show on Artists' })).not.toBeInTheDocument()
  })

  it('sorts a shelf A–Z, and drags items into a custom order', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    for (const title of ['Frieren', 'Arcane', 'Lazarus']) {
      await addItem(user, 'Animation', title)
    }
    const shelf = () => screen.getByRole('region', { name: 'Animation' })
    const order = () =>
      within(shelf())
        .getAllByRole('button', { name: /^Delete (?!shelf$)/ })
        .map((button) => button.getAttribute('aria-label')?.replace('Delete ', ''))

    expect(order()).toEqual(['Frieren', 'Arcane', 'Lazarus'])

    await user.selectOptions(screen.getByLabelText('Sort Animation'), 'A–Z')
    expect(order()).toEqual(['Arcane', 'Frieren', 'Lazarus'])

    await user.selectOptions(screen.getByLabelText('Sort Animation'), 'Custom')
    // Drag Lazarus onto the right edge of Frieren, so it lands just after it (the middle would group them).
    const slot = (title: string) => {
      const li = screen.getByRole('button', { name: `Open ${title}` }).closest('li') as HTMLElement
      vi.spyOn(li, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ x: 0, width: 100, height: 150 }))
      return li
    }
    const dataTransfer = { setData: () => {}, effectAllowed: '' }
    fireEvent.dragStart(slot('Lazarus'), { dataTransfer })
    dragOverAt(slot('Frieren'), 90, dataTransfer)
    fireEvent.drop(slot('Frieren'), { dataTransfer })
    expect(order()).toEqual(['Frieren', 'Lazarus', 'Arcane'])

    unmount()
    render(<App />)
    expect(order()).toEqual(['Frieren', 'Lazarus', 'Arcane'])
  })

  it('rates items in the pop-up, sorts by top rated, and keeps it after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await addItem(user, 'Animation', 'Goodbye Lara')
    await addItem(user, 'Animation', 'Young Ladies')

    const rate = async (title: string, stars: string) => {
      await user.click(screen.getByRole('button', { name: `Open ${title}` }))
      const dialog = screen.getByRole('dialog', { name: title })
      await user.click(within(dialog).getByRole('radio', { name: stars }))
      await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    }
    await rate('Goodbye Lara', '3.5 stars')
    await rate('Young Ladies', '4.5 stars')

    await user.selectOptions(screen.getByLabelText('Sort Animation'), 'Top rated')
    const order = () =>
      within(screen.getByRole('region', { name: 'Animation' }))
        .getAllByRole('button', { name: /^Open / })
        .map((button) => button.getAttribute('aria-label'))
    expect(order()).toEqual(['Open Young Ladies', 'Open Goodbye Lara'])

    unmount()
    render(<App />)
    expect(order()).toEqual(['Open Young Ladies', 'Open Goodbye Lara'])
    expect(screen.getByRole('img', { name: 'Rated 4.5 stars' })).toBeInTheDocument()
  })

  it('opens a pop-up with the link instead of following it', async () => {
    const user = userEvent.setup()
    render(<App />)
    const dialog = await openAddDialog(user, 'Animation')
    await user.type(within(dialog).getByLabelText('Title'), 'Arcane')
    await user.type(within(dialog).getByLabelText(/^Link/), 'https://www.netflix.com/arcane')
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

    await user.click(screen.getByRole('button', { name: 'Open Arcane' }))
    const detail = screen.getByRole('dialog', { name: 'Arcane' })
    expect(within(detail).getByRole('link', { name: /Open on netflix.com/ })).toHaveAttribute(
      'href',
      'https://www.netflix.com/arcane',
    )
  })

  it('tags only unfinished items on the shelf', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addItem(user, 'Animation', 'Frieren')
    const shelf = screen.getByRole('region', { name: 'Animation' })
    expect(within(shelf).queryByText('To watch', { selector: '.planned-tag' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Open Frieren' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'To watch' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))
    expect(within(shelf).getByText('To watch', { selector: '.planned-tag' })).toBeInTheDocument()
  })

  it('only lets finished items be rated', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addItem(user, 'Animation', 'Frieren')
    await user.click(screen.getByRole('button', { name: 'Open Frieren' }))
    const dialog = screen.getByRole('dialog', { name: 'Frieren' })
    await user.click(within(dialog).getByRole('button', { name: 'To watch' }))
    expect(within(dialog).queryByRole('radiogroup')).not.toBeInTheDocument()
    expect(within(dialog).getByText(/rate it once/)).toBeInTheDocument()
  })

  it('shows favourites on their own shelves in the Favourites tab, after a reload too', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await addItem(user, 'Animation', 'Goodbye Lara')
    await addItem(user, 'Animation', 'Arcane')
    await user.click(screen.getByRole('button', { name: 'Add Goodbye Lara to favourites' }))

    unmount()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Favourites' }))
    const shelf = screen.getByRole('region', { name: 'Animation' })
    expect(within(shelf).getByRole('button', { name: 'Open Goodbye Lara' })).toBeInTheDocument()
    expect(within(shelf).queryByRole('button', { name: 'Open Arcane' })).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Live action' })).not.toBeInTheDocument()
  })

  it('removes a favourite from the tab but keeps it on its shelf', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addItem(user, 'Animation', 'Goodbye Lara')
    await user.click(screen.getByRole('button', { name: 'Open Goodbye Lara' }))
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Add Goodbye Lara to favourites',
      }),
    )
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))

    await user.click(screen.getByRole('button', { name: 'Favourites' }))
    await user.click(screen.getByRole('button', { name: 'Remove Goodbye Lara from favourites' }))
    expect(screen.getByText('No favourites yet.')).toBeInTheDocument()

    await goToShelf(user, 'Animation')
    expect(screen.getByRole('button', { name: 'Open Goodbye Lara' })).toBeInTheDocument()
  })

  it('keeps a pop-up open when a press inside it is let go outside, but closes on a click outside', async () => {
    const user = userEvent.setup()
    render(<App />)
    const dialog = await openAddDialog(user, 'Animation')
    const backdrop = dialog.parentElement as HTMLElement
    // Selecting the typed title with a big sweep: pressed in the Title box, let go on the dark area.
    fireEvent.mouseDown(within(dialog).getByLabelText('Title'))
    fireEvent.mouseUp(backdrop)
    fireEvent.click(backdrop)
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.click(backdrop)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('lets an item be a favourite straight from the add form', async () => {
    const user = userEvent.setup()
    render(<App />)
    const dialog = await openAddDialog(user, 'Animation')
    await user.type(within(dialog).getByLabelText('Title'), 'Goodbye Lara')
    await user.click(within(dialog).getByRole('button', { name: 'Add Goodbye Lara to favourites' }))
    expect(
      within(dialog).getByRole('button', { name: 'Remove Goodbye Lara from favourites' }),
    ).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

    expect(screen.getByRole('button', { name: 'Remove Goodbye Lara from favourites' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'History' }))
    const history = screen.getByRole('dialog', { name: 'History' })
    expect(within(history).getAllByRole('listitem')).toHaveLength(1)
    expect(within(history).getByText('Added “Goodbye Lara” to “Animation”')).toBeInTheDocument()
  })

  it('lets an artist be a favourite straight from the add form', async () => {
    const user = userEvent.setup()
    render(<App />)
    const dialog = await openAddDialog(user, 'Artists')
    await user.type(within(dialog).getByLabelText(/^Name/), 'Wlop')
    await user.click(within(dialog).getByRole('button', { name: 'Add Wlop to favourites' }))
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
    await user.click(screen.getByRole('button', { name: 'Favourites' }))
    expect(
      within(screen.getByRole('region', { name: 'Artists' })).getByRole('button', { name: 'Open Wlop' }),
    ).toBeInTheDocument()
  })

  it('lets artists be favourites from their page', async () => {
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Artists')
    await addItem(user, 'Artists', 'Wlop')
    await user.click(screen.getByRole('button', { name: 'Open Wlop' }))
    await user.click(screen.getByRole('button', { name: 'Add Wlop to favourites' }))
    expect(screen.getByRole('button', { name: 'Remove Wlop from favourites' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )

    await user.click(screen.getByRole('button', { name: 'Favourites' }))
    expect(
      within(screen.getByRole('region', { name: 'Artists' })).getByRole('button', {
        name: 'Open Wlop',
      }),
    ).toBeInTheDocument()
  })

  it("collects favourite art books from every artist onto one shelf", async () => {
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Artists')
    for (const [artist, book] of [
      ['Wlop', 'Ghostblade'],
      ['Kim Jung Gi', 'Sketch Collection'],
    ]) {
      await addItem(user, 'Artists', artist)
      await user.click(screen.getByRole('button', { name: `Open ${artist}` }))
      await addItem(user, 'Art books', book)
      await user.click(screen.getByRole('button', { name: `Add ${book} to favourites` }))
      await user.click(screen.getByRole('button', { name: /Back to Art/ }))
    }

    await user.click(screen.getByRole('button', { name: 'Favourites' }))
    const artBooks = screen.getByRole('region', { name: 'Art books' })
    expect(within(artBooks).getByText('by Wlop')).toBeInTheDocument()
    expect(within(artBooks).getByText('by Kim Jung Gi')).toBeInTheDocument()
    expect(within(artBooks).getAllByRole('button', { name: /^Open / })).toHaveLength(2)
  })

  it('keeps art books, tutorials, and websites on their own shelves in Art', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await goToShelf(user, 'Artists')

    let dialog = await openAddDialog(user, 'Art books')
    expect(within(dialog).getByLabelText('Status')).toHaveDisplayValue('Want')
    expect(within(dialog).queryByLabelText('Type')).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Title'), 'The Art of Arcane')
    await user.type(within(dialog).getByLabelText(/^Link/), 'https://www.3dtotal.com/shop')
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

    dialog = await openAddDialog(user, 'Tutorials')
    const typeOptions = within(within(dialog).getByLabelText('Type')).getAllByRole('option')
    expect(typeOptions.map((option) => option.textContent)).toEqual(['Video', 'Article', 'Image'])
    await user.type(within(dialog).getByLabelText('Title'), 'Drawing hands')
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

    dialog = await openAddDialog(user, 'Websites')
    expect(within(dialog).queryByLabelText('Status')).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Title'), 'Character Design References')
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

    unmount()
    render(<App />)
    await goToShelf(user, 'Art books')
    const artBooks = screen.getByRole('region', { name: 'Art books' })
    await user.click(
      within(within(artBooks).getByRole('group', { name: 'Show on Art books' })).getByRole(
        'button',
        { name: 'Want' },
      ),
    )
    expect(
      within(artBooks).getByRole('button', { name: 'Open The Art of Arcane' }),
    ).toBeInTheDocument()
    await goToShelf(user, 'Tutorials')
    expect(
      within(screen.getByRole('region', { name: 'Tutorials' })).getByText('To do', {
        selector: '.planned-tag',
      }),
    ).toBeInTheDocument()
    await goToShelf(user, 'Websites')
    expect(
      within(screen.getByRole('region', { name: 'Websites' })).getByRole('button', {
        name: 'Open Character Design References',
      }),
    ).toBeInTheDocument()
  })

  describe('searching for a title while adding', () => {
    afterEach(() => vi.unstubAllGlobals())

    const frierenFromAniList = {
      data: {
        Page: {
          media: [
            {
              id: 154587,
              title: { english: "Frieren: Beyond Journey's End", romaji: 'Sousou no Frieren' },
              format: 'TV',
              countryOfOrigin: 'JP',
              startDate: { year: 2023 },
              coverImage: { extraLarge: 'https://example.com/frieren.jpg', large: null },
            },
          ],
        },
      },
    }

    const frierenFromKitsu = {
      data: [
        {
          id: '46474',
          attributes: {
            canonicalTitle: 'Sousou no Frieren',
            titles: { en: "Frieren: Beyond Journey's End", en_jp: 'Sousou no Frieren' },
            subtype: 'TV',
            startDate: '2023-09-29',
            posterImage: { large: 'https://example.com/frieren-kitsu.jpg' },
          },
        },
      ],
    }
    const noAniListMatches = { data: { Page: { media: [] } } }

    /** A fake internet: AniList and Kitsu each answer with the given results. */
    function fakeDatabases(aniList: unknown, kitsu: unknown) {
      return vi.fn(async (url: string | URL) =>
        String(url).startsWith('https://graphql.anilist.co')
          ? new Response(JSON.stringify(aniList))
          : new Response(JSON.stringify(kitsu)),
      )
    }

    it('fills in the title and cover from a picked match', async () => {
      vi.stubGlobal('fetch', fakeDatabases(frierenFromAniList, frierenFromKitsu))
      const user = userEvent.setup()
      render(<App />)
      const dialog = await openAddDialog(user, 'Animation')
      await user.type(within(dialog).getByLabelText('Title'), 'Frieren')
      await user.click(
        await within(dialog).findByRole('button', { name: /Frieren: Beyond Journey's End/ }),
      )

      expect(within(dialog).getByLabelText('Title')).toHaveValue("Frieren: Beyond Journey's End")
      expect(within(dialog).getByLabelText(/Cover image link/)).toHaveValue(
        'https://example.com/frieren.jpg',
      )
      expect(within(dialog).queryByRole('list', { name: 'Matching titles' })).toBeNull()
      await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
      expect(screen.getByAltText("Cover of Frieren: Beyond Journey's End")).toBeInTheDocument()
    })

    it('closes the floating suggestions on Escape or a click elsewhere, and reopens them on typing', async () => {
      vi.stubGlobal('fetch', fakeDatabases(frierenFromAniList, frierenFromKitsu))
      const user = userEvent.setup()
      render(<App />)
      const dialog = await openAddDialog(user, 'Animation')
      const title = within(dialog).getByLabelText('Title')
      await user.type(title, 'Frieren')
      await within(dialog).findByRole('list', { name: 'Matching titles' })

      // Escape closes only the list, not the whole form.
      await user.keyboard('{Escape}')
      expect(within(dialog).queryByRole('list', { name: 'Matching titles' })).toBeNull()
      expect(screen.getByRole('dialog')).toBeInTheDocument()

      await user.type(title, ' ')
      await within(dialog).findByRole('list', { name: 'Matching titles' })
      await user.click(within(dialog).getByLabelText('Status'))
      expect(within(dialog).queryByRole('list', { name: 'Matching titles' })).toBeNull()

      await user.type(title, 'x')
      await within(dialog).findByRole('list', { name: 'Matching titles' })
      await user.tab()
      await user.tab()
      expect(within(dialog).queryByRole('list', { name: 'Matching titles' })).toBeNull()
    })

    it('lists a title found in both databases only once', async () => {
      vi.stubGlobal('fetch', fakeDatabases(frierenFromAniList, frierenFromKitsu))
      const user = userEvent.setup()
      render(<App />)
      const dialog = await openAddDialog(user, 'Animation')
      await user.type(within(dialog).getByLabelText('Title'), 'Frieren')
      const matches = await within(dialog).findByRole('list', { name: 'Matching titles' })
      expect(within(matches).getAllByRole('button')).toHaveLength(1)
    })

    it('finds Frieren from just "fri", even though AniList needs the whole word', async () => {
      vi.stubGlobal('fetch', fakeDatabases(noAniListMatches, frierenFromKitsu))
      const user = userEvent.setup()
      render(<App />)
      const dialog = await openAddDialog(user, 'Animation')
      await user.type(within(dialog).getByLabelText('Title'), 'fri')
      await user.click(
        await within(dialog).findByRole('button', { name: /Frieren: Beyond Journey's End/ }),
      )
      expect(within(dialog).getByLabelText(/Cover image link/)).toHaveValue(
        'https://example.com/frieren-kitsu.jpg',
      )
    })

    it('still lets you fill it in yourself when the search fails', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => {
          throw new TypeError('offline')
        }),
      )
      const user = userEvent.setup()
      render(<App />)
      const dialog = await openAddDialog(user, 'Animation')
      await user.type(within(dialog).getByLabelText('Title'), 'Frieren')
      expect(await within(dialog).findByText(/Couldn't search right now/)).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
      expect(screen.getByRole('button', { name: 'Open Frieren' })).toBeInTheDocument()
    })

    it("doesn't search on shelves without a title database", async () => {
      const fetchSpy = vi.fn()
      vi.stubGlobal('fetch', fetchSpy)
      const user = userEvent.setup()
      render(<App />)
      const dialog = await openAddDialog(user, 'Art books')
      await user.type(within(dialog).getByLabelText('Title'), 'Loomis')
      await new Promise((resolve) => setTimeout(resolve, 500))
      expect(fetchSpy).not.toHaveBeenCalled()
    })

    /** A fake internet: Wikipedia finds shows, films, and games; TVmaze has show posters. */
    function fakeLiveActionAndGames() {
      return vi.fn(async (url: string | URL) => {
        const address = decodeURIComponent(String(url)).replaceAll('+', ' ')
        if (address.startsWith('https://api.rawg.io')) {
          return new Response(
            JSON.stringify({
              results: [
                { name: 'Genshin Impact', background_image: 'https://media.rawg.io/genshin.jpg' },
              ],
            }),
          )
        }
        if (address.startsWith('https://www.cheapshark.com')) {
          return new Response(
            JSON.stringify(
              address.includes('title=Hollow Knight')
                ? [{ external: 'Hollow Knight', steamAppID: '367520' }]
                : [],
            ),
          )
        }
        if (address.startsWith('https://api.tvmaze.com/singlesearch/shows')) {
          return address.includes('q=Severance')
            ? new Response(
                JSON.stringify({
                  premiered: '2022-02-18',
                  image: { original: 'https://example.com/severance.jpg' },
                }),
              )
            : new Response('null', { status: 404 })
        }
        const page = (title: string, description: string) => ({
          query: { pages: { 1: { pageid: 1, index: 1, title, description } } },
        })
        const answer = address.includes('Infobox television')
          ? page('Severance (TV series)', 'American television series')
          : address.includes('Infobox film')
            ? page('Severance (film)', '2006 film')
            : address.includes('intitle:genshin')
              ? page('Genshin Impact', '2020 video game')
              : page('Hollow Knight', '2017 video game')
        return new Response(JSON.stringify(answer))
      })
    }

    it('searches TVmaze and Wikipedia on Live action, filling in a show and poster', async () => {
      vi.stubGlobal('fetch', fakeLiveActionAndGames())
      const user = userEvent.setup()
      render(<App />)
      const dialog = await openAddDialog(user, 'Live action')
      await user.type(within(dialog).getByLabelText('Title'), 'sever')
      const matches = await within(dialog).findByRole('list', { name: 'Matching titles' })
      expect(within(matches).getAllByRole('button').map((match) => match.textContent)).toEqual([
        'SeveranceShow · 2022',
        'SeveranceMovie · 2006',
      ])
      await user.click(within(matches).getAllByRole('button')[0])
      expect(within(dialog).getByLabelText('Title')).toHaveValue('Severance')
      expect(within(dialog).getByLabelText(/Cover image link/)).toHaveValue(
        'https://example.com/severance.jpg',
      )
      expect(within(dialog).getByLabelText('Type')).toHaveValue('Show')
    })

    it("uses RAWG's picture for a game Steam doesn't sell, when there's a key", async () => {
      vi.stubEnv('VITE_RAWG_KEY', 'test-key')
      const fetchSpy = fakeLiveActionAndGames()
      vi.stubGlobal('fetch', fetchSpy)
      const user = userEvent.setup()
      render(<App />)
      const dialog = await openAddDialog(user, 'AAA games')
      await user.type(within(dialog).getByLabelText('Title'), 'genshin')
      await user.click(await within(dialog).findByRole('button', { name: /^Genshin Impact/ }))
      expect(within(dialog).getByLabelText(/Cover image link/)).toHaveValue(
        'https://media.rawg.io/genshin.jpg',
      )
      vi.unstubAllEnvs()
    })

    it('skips RAWG when there is no key, as in a fresh copy of the project', async () => {
      vi.stubEnv('VITE_RAWG_KEY', '')
      const fetchSpy = fakeLiveActionAndGames()
      vi.stubGlobal('fetch', fetchSpy)
      const user = userEvent.setup()
      render(<App />)
      const dialog = await openAddDialog(user, 'AAA games')
      await user.type(within(dialog).getByLabelText('Title'), 'genshin')
      await within(dialog).findByRole('button', { name: /^Genshin Impact/ })
      const asked = fetchSpy.mock.calls.map(([url]) => String(url))
      expect(asked.some((url) => url.startsWith('https://api.rawg.io'))).toBe(false)
      vi.unstubAllEnvs()
    })

    it('searches Wikipedia for games on a game shelf', async () => {
      vi.stubGlobal('fetch', fakeLiveActionAndGames())
      const user = userEvent.setup()
      render(<App />)
      const dialog = await openAddDialog(user, 'Indie games')
      await user.type(within(dialog).getByLabelText('Title'), 'hollow')
      await user.click(await within(dialog).findByRole('button', { name: /^Hollow Knight/ }))
      expect(within(dialog).getByLabelText('Title')).toHaveValue('Hollow Knight')
      expect(within(dialog).getByLabelText(/Cover image link/)).toHaveValue(
        'https://cdn.cloudflare.steamstatic.com/steam/apps/367520/library_600x900.jpg',
      )
    })
  })

  it('keeps the chosen look: no ledge or circle-shelf switches, shelves on the scroll', () => {
    render(<App />)
    expect(screen.queryByLabelText('Shelf ledge')).toBeNull()
    expect(screen.queryByLabelText('Circle shelves')).toBeNull()
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    expect(sidebar.querySelector('.circle-shelves-scroll')).not.toBeNull()
  })

  it('picks a background from Atmosphere in the sidebar and remembers it', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    expect(screen.queryByLabelText('Background')).toBeNull()
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    await user.click(within(sidebar).getByRole('button', { name: /^Atmosphere/ }))
    const choices = within(sidebar).getByRole('group', { name: 'Atmosphere' })
    const names = within(choices)
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(names).not.toContain('Deep stacks')
    expect(names).toEqual([
      'Dusty library',
      'Morning light',
      'Golden hour',
      'Moonlit stacks',
      'Midnight archive',
      'Window lattice',
      'Torchlit hall',
      'Candlelit reading room',
    ])
    await user.click(within(choices).getByRole('button', { name: 'Torchlit hall' }))
    expect(document.documentElement.dataset.background).toBe('torchlit')

    unmount()
    render(<App />)
    expect(document.documentElement.dataset.background).toBe('torchlit')
    expect(screen.getByRole('button', { name: /^Atmosphere: Torchlit hall/ })).toBeInTheDocument()
  })

  it('falls back to Dusty library if the saved background was removed', () => {
    localStorage.setItem('art-library-design-preview', JSON.stringify({ background: 'rainy' }))
    render(<App />)
    expect(document.documentElement.dataset.background).toBe('dusty')
  })

  it('reaches a shelf in another section from the scroll under the circle', async () => {
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Indie games')
    expect(screen.getByRole('heading', { name: 'Indie games' })).toBeInTheDocument()
  })

  it('keeps the magic circle still when picking a section, with no turning arrows', async () => {
    const user = userEvent.setup()
    render(<App />)
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    const read = within(sidebar).getByRole('button', { name: 'Read' })
    const placeBefore = read.style.transform
    expect(within(sidebar).queryByRole('button', { name: /^Turn to/ })).toBeNull()

    await user.click(read)
    expect(screen.getByRole('heading', { name: 'Novels' })).toBeInTheDocument()
    expect(read).toHaveAttribute('aria-current', 'true')
    expect(within(sidebar).getByRole('button', { name: 'Read' }).style.transform).toBe(placeBefore)
    expect((document.querySelector('.circle-ring') as HTMLElement).style.transform).toBe('')
  })

  it('unrolls the scroll again only when switching to another section', async () => {
    const user = userEvent.setup()
    render(<App />)
    const scroll = () => document.querySelector('.circle-shelves-scroll')
    const watchScroll = scroll()
    await goToShelf(user, 'Live action')
    expect(scroll()).toBe(watchScroll)
    await goToShelf(user, 'Novels')
    expect(scroll()).not.toBe(watchScroll)
    expect(scroll()).toHaveClass('unfurl')
  })

  it('puts Favourites in the middle of the magic circle, lit while open', async () => {
    const user = userEvent.setup()
    render(<App />)
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    expect(sidebar.firstElementChild).toHaveClass('circle-stage')
    const favourites = within(sidebar).getByRole('button', { name: 'Favourites' })
    expect(favourites).toBe(sidebar.querySelector('.circle-stage .circle-center'))
    // The section name no longer shows in the middle, only on its ring button.
    const circle = sidebar.querySelector('.circle-stage') as HTMLElement
    expect(within(circle).getAllByText('Watch')).toHaveLength(1)
    await user.click(favourites)
    expect(screen.getByRole('heading', { name: '♥ Favourites' })).toBeInTheDocument()
    expect(favourites).toHaveAttribute('aria-current', 'page')

    await user.click(within(sidebar).getByRole('button', { name: 'Read' }))
    expect(screen.getByRole('heading', { name: 'Novels' })).toBeInTheDocument()
    expect(favourites).not.toHaveAttribute('aria-current')
  })

  it('unrolls the Favourites shelves on the scroll, each jumping to its group', async () => {
    const user = userEvent.setup()
    render(<App />)
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    const scroll = () => sidebar.querySelector('.circle-shelves-scroll') as HTMLElement
    await user.click(within(sidebar).getByRole('button', { name: 'Favourites' }))
    expect(within(sidebar).getByText('No favourites yet')).toBeInTheDocument()

    await addItem(user, 'Animation', 'Arcane')
    await user.click(screen.getByRole('button', { name: 'Add Arcane to favourites' }))
    await addItem(user, 'Novels', 'Piranesi')
    await user.click(screen.getByRole('button', { name: 'Add Piranesi to favourites' }))
    const novelsScroll = scroll()

    await user.click(within(sidebar).getByRole('button', { name: 'Favourites' }))
    expect(scroll()).not.toBe(novelsScroll)
    expect(scroll()).toHaveClass('unfurl')
    const shelfNames = within(scroll())
      .getAllByRole('button')
      .map((button) => button.textContent)
    expect(shelfNames).toEqual(['Animation1', 'Novels1'])

    const jumps: Element[] = []
    Element.prototype.scrollIntoView = vi.fn(function (this: Element) {
      jumps.push(this)
    })
    await user.click(within(scroll()).getByRole('button', { name: 'Novels1' }))
    expect(jumps).toEqual([screen.getByRole('region', { name: 'Novels' })])
  })

  it('clicks are silent: the page-turn sound is gone', async () => {
    const played: string[] = []
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      played.push(this.src)
      return Promise.resolve()
    })
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Read' }))
    await user.click(screen.getByRole('button', { name: 'Add item to Novels' }))
    expect(played).toEqual([])
  })

  describe('editing an item after adding it', () => {
    const COVER = 'https://example.com/arcane.jpg'

    async function openArcane(user: User) {
      await user.click(screen.getByRole('button', { name: 'Open Arcane' }))
      return screen.getByRole('dialog', { name: 'Arcane' })
    }

    it('changes the cover from the pop-up, on the shelf too, after a reload', async () => {
      const user = userEvent.setup()
      const { unmount } = render(<App />)
      await addItem(user, 'Animation', 'Arcane')
      let dialog = await openArcane(user)
      await user.click(within(dialog).getByRole('button', { name: '✎ Cover link' }))
      await user.type(within(dialog).getByLabelText('Cover image link'), `${COVER}{Enter}`)
      expect(within(dialog).getByRole('img', { name: 'Cover of Arcane' })).toHaveAttribute(
        'src',
        COVER,
      )
      await user.click(within(dialog).getByRole('button', { name: 'Close' }))
      expect(document.querySelector(`.main-content img[src="${COVER}"]`)).not.toBeNull()

      unmount()
      render(<App />)
      dialog = await openArcane(user)
      expect(within(dialog).getByRole('img', { name: 'Cover of Arcane' })).toHaveAttribute(
        'src',
        COVER,
      )
    })

    it('edits the link, and Open on … follows it', async () => {
      const user = userEvent.setup()
      render(<App />)
      await addItem(user, 'Animation', 'Arcane')
      const dialog = await openArcane(user)
      expect(within(dialog).getByText('No link added.')).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: '✎ Edit link' }))
      await user.type(
        within(dialog).getByLabelText('Link'),
        'https://www.netflix.com/title/81435684{Enter}',
      )
      expect(within(dialog).getByRole('link', { name: /^Open on/ })).toHaveAttribute(
        'href',
        'https://www.netflix.com/title/81435684',
      )
    })

    it("refuses a link that isn't a web address, keeping the old one", async () => {
      const user = userEvent.setup()
      render(<App />)
      await addItem(user, 'Animation', 'Arcane')
      const dialog = await openArcane(user)
      await user.click(within(dialog).getByRole('button', { name: '✎ Edit link' }))
      await user.type(within(dialog).getByLabelText('Link'), 'abc{Enter}')
      expect(within(dialog).getByText('Paste a web address starting with https://')).toBeVisible()
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      expect(within(dialog).getByText('No link added.')).toBeInTheDocument()
      expect(screen.getByRole('dialog', { name: 'Arcane' })).toBeInTheDocument()
    })

    it("changes the type with the shelf's own types, after a reload", async () => {
      const user = userEvent.setup()
      const { unmount } = render(<App />)
      await addItem(user, 'Animation', 'Arcane')
      let dialog = await openArcane(user)
      const typePicker = within(dialog).getByLabelText('Type')
      expect(within(typePicker).getAllByRole('option').map((option) => option.textContent)).toEqual(
        ['Anime', 'Anime movie', 'Animated show', 'Animated short'],
      )
      await user.selectOptions(typePicker, 'Animated show')

      unmount()
      render(<App />)
      dialog = await openArcane(user)
      expect(within(dialog).getByLabelText('Type')).toHaveValue('Animated show')
    })
  })

  describe("customizing a shelf's types", () => {
    async function openTypes(user: User, shelfName: string) {
      await goToShelf(user, shelfName)
      await user.click(screen.getByRole('button', { name: `More for ${shelfName}` }))
      await user.click(screen.getByRole('menuitem', { name: 'Edit types' }))
      return screen.getByRole('group', { name: `Types on ${shelfName}` })
    }

    async function addType(user: User, panel: HTMLElement, type: string) {
      await user.type(within(panel).getByLabelText('New type name'), `${type}{Enter}`)
    }

    async function typesInAddForm(user: User, shelfName: string) {
      const dialog = await openAddDialog(user, shelfName)
      const types = within(within(dialog).getByLabelText('Type'))
        .getAllByRole('option')
        .map((option) => option.textContent)
      await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
      return types
    }

    it('adds a type that the add form offers, and removes it again', async () => {
      const user = userEvent.setup()
      render(<App />)
      const panel = await openTypes(user, 'Live action')
      await addType(user, panel, 'Documentary')
      expect(await typesInAddForm(user, 'Live action')).toEqual([
        'Movie',
        'Show',
        'Drama',
        'Documentary',
      ])

      await user.click(within(panel).getByRole('button', { name: 'Remove type Documentary' }))
      expect(await typesInAddForm(user, 'Live action')).toEqual(['Movie', 'Show', 'Drama'])
    })

    it('keeps added types after a reload', async () => {
      const user = userEvent.setup()
      const { unmount } = render(<App />)
      await addType(user, await openTypes(user, 'Live action'), 'Documentary')
      unmount()
      render(<App />)
      const panel = await openTypes(user, 'Live action')
      expect(within(panel).getByText('Documentary')).toBeInTheDocument()
    })

    it('refuses a type the shelf already has, ignoring capitals', async () => {
      const user = userEvent.setup()
      render(<App />)
      const panel = await openTypes(user, 'Animation')
      await addType(user, panel, 'anime')
      expect(within(panel).getByText('“Anime” is already a type here.')).toBeInTheDocument()
      expect(within(panel).getAllByRole('button', { name: /^Remove type/ })).toHaveLength(4)
    })

    it('gives a new shelf its own types', async () => {
      const user = userEvent.setup()
      render(<App />)
      const sidebar = screen.getByRole('navigation', { name: 'Library' })
      await user.click(within(sidebar).getByRole('button', { name: '+ New shelf' }))
      await user.type(within(sidebar).getByLabelText('New shelf name'), 'Cartoons{Enter}')
      const panel = await openTypes(user, 'Cartoons')
      await addType(user, panel, 'Show')
      await addType(user, panel, 'Short')
      expect(await typesInAddForm(user, 'Cartoons')).toEqual(['Show', 'Short'])
    })

    it('notes which types power title search', async () => {
      const user = userEvent.setup()
      render(<App />)
      const panel = await openTypes(user, 'Animation')
      const anime = within(panel).getByText('Anime', { exact: true }).closest('li') as HTMLElement
      expect(anime).toHaveTextContent('powers title search')
      const movie = within(panel).getByText('Anime movie').closest('li') as HTMLElement
      expect(movie).not.toHaveTextContent('powers title search')
    })

    it('lets items keep a type that was removed from their shelf', async () => {
      const user = userEvent.setup()
      render(<App />)
      await addItem(user, 'Live action', 'Severance')
      const panel = await openTypes(user, 'Live action')
      await user.click(within(panel).getByRole('button', { name: 'Remove type Movie' }))
      await user.click(screen.getByRole('button', { name: 'Open Severance' }))
      const dialog = screen.getByRole('dialog', { name: 'Severance' })
      expect(within(dialog).getByLabelText('Type')).toHaveValue('Movie')
    })
  })

  describe('the ⋯ menus for shelves and sections', () => {
    it('keeps only the filter and sort on the shelf line, with types and delete in ⋯', async () => {
      const user = userEvent.setup()
      render(<App />)
      const shelf = screen.getByRole('region', { name: 'Animation' })
      expect(within(shelf).queryByRole('button', { name: 'Delete shelf' })).toBeNull()
      expect(within(shelf).queryByRole('button', { name: /^Types/ })).toBeNull()
      expect(screen.queryByRole('button', { name: 'Delete section' })).toBeNull()

      await user.click(within(shelf).getByRole('button', { name: 'More for Animation' }))
      expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
        'Find series',
        'Edit types',
        'Delete shelf',
      ])
    })

    it('deletes a shelf from its ⋯ menu, and Undo brings it back', async () => {
      const user = userEvent.setup()
      render(<App />)
      await goToShelf(user, 'Live action')
      await user.click(screen.getByRole('button', { name: 'More for Live action' }))
      await user.click(screen.getByRole('menuitem', { name: 'Delete shelf' }))
      expect(screen.queryByRole('heading', { name: 'Live action' })).toBeNull()
      await user.click(screen.getByRole('button', { name: 'Undo' }))
      const sidebar = screen.getByRole('navigation', { name: 'Library' })
      expect(within(sidebar).getByRole('button', { name: /^Live action\d/ })).toBeInTheDocument()
    })

    it('deletes a section from its ⋯ menu', async () => {
      const user = userEvent.setup()
      render(<App />)
      await user.click(screen.getByRole('button', { name: 'More for Watch' }))
      await user.click(screen.getByRole('menuitem', { name: 'Delete section' }))
      const sidebar = screen.getByRole('navigation', { name: 'Library' })
      expect(within(sidebar).queryByRole('button', { name: 'Watch' })).toBeNull()
    })

    it('closes the menu without deleting on Escape or a click elsewhere', async () => {
      const user = userEvent.setup()
      render(<App />)
      await user.click(screen.getByRole('button', { name: 'More for Animation' }))
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('menu')).toBeNull()

      await user.click(screen.getByRole('button', { name: 'More for Animation' }))
      await user.click(screen.getByRole('heading', { name: 'Animation' }))
      expect(screen.queryByRole('menu')).toBeNull()
      expect(screen.getByRole('heading', { name: 'Animation' })).toBeInTheDocument()
    })
  })

  describe('games with several genres', () => {
    it('shows Indie games and AAA games, each with genres as types', async () => {
      const user = userEvent.setup()
      render(<App />)
      const sidebar = screen.getByRole('navigation', { name: 'Library' })
      await user.click(within(sidebar).getByRole('button', { name: 'Games' }))
      const shelves = within(sidebar)
        .getAllByRole('button', { name: /games\d+$/ })
        .map((shelf) => shelf.textContent?.replace(/\d+$/, ''))
      expect(shelves).toEqual(['AAA games', 'Indie games'])
    })

    it('ticks several genres for a game, and changes them in its pop-up later', async () => {
      const user = userEvent.setup()
      const { unmount } = render(<App />)
      let dialog = await openAddDialog(user, 'AAA games')
      const genres = within(dialog).getByRole('group', { name: 'Types' })
      const names = within(genres)
        .getAllByRole('checkbox')
        .map((box) => box.getAttribute('name'))
      expect(names).toEqual(['FPS', 'Story / Visual novel', 'Gacha', 'Open world', 'RPG'])
      await user.type(within(dialog).getByLabelText('Title'), 'Genshin Impact')
      for (const genre of ['Gacha', 'Open world', 'RPG']) {
        await user.click(within(genres).getByRole('checkbox', { name: genre }))
      }
      await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

      unmount()
      render(<App />)
      await goToShelf(user, 'AAA games')
      await user.click(screen.getByRole('button', { name: 'Open Genshin Impact' }))
      dialog = screen.getByRole('dialog', { name: 'Genshin Impact' })
      const ticked = () =>
        within(within(dialog).getByRole('group', { name: 'Types' }))
          .getAllByRole('checkbox')
          .filter((box) => (box as HTMLInputElement).checked)
          .map((box) => box.getAttribute('name'))
      expect(ticked()).toEqual(['Gacha', 'Open world', 'RPG'])
      await user.click(within(dialog).getByRole('checkbox', { name: 'RPG' }))
      expect(ticked()).toEqual(['Gacha', 'Open world'])
    })
  })

  describe('choosing what a new shelf holds', () => {
    async function newShelf(user: User, section: string, name: string, holds?: string) {
      const sidebar = screen.getByRole('navigation', { name: 'Library' })
      await user.click(within(sidebar).getByRole('button', { name: section }))
      await user.click(within(sidebar).getByRole('button', { name: '+ New shelf' }))
      if (holds) {
        const choice = within(sidebar).getByRole('radiogroup', { name: 'Holds' })
        await user.click(within(choice).getByRole('radio', { name: holds }))
      }
      await user.type(within(sidebar).getByLabelText('New shelf name'), `${name}{Enter}`)
    }

    it('offers Items, Artists, and Links, with Items chosen at first', async () => {
      const user = userEvent.setup()
      render(<App />)
      const sidebar = screen.getByRole('navigation', { name: 'Library' })
      await user.click(within(sidebar).getByRole('button', { name: '+ New shelf' }))
      const choice = within(sidebar).getByRole('radiogroup', { name: 'Holds' })
      const values = within(choice)
        .getAllByRole('radio')
        .map((radio) => radio.getAttribute('value'))
      expect(values).toEqual(['media', 'artists', 'links'])
      expect(within(choice).getByRole('radio', { name: 'Items' })).toBeChecked()
    })

    it('makes a links shelf in Art, asking only for a name, picture, and link', async () => {
      const user = userEvent.setup()
      render(<App />)
      await newShelf(user, 'Art', 'Brushes', 'Links')
      expect(screen.getByRole('heading', { name: 'Brushes' })).toBeInTheDocument()
      await user.click(screen.getByRole('button', { name: 'Add item to Brushes' }))
      const dialog = screen.getByRole('dialog')
      expect(within(dialog).queryByLabelText('Status')).toBeNull()
      expect(within(dialog).getByLabelText(/^Link/)).toBeInTheDocument()
    })

    it('makes an items shelf in Art, with a status, by default', async () => {
      const user = userEvent.setup()
      render(<App />)
      await newShelf(user, 'Art', 'Courses')
      await user.click(screen.getByRole('button', { name: 'Add item to Courses' }))
      expect(within(screen.getByRole('dialog')).getByLabelText('Status')).toBeInTheDocument()
    })

    it('makes an artists shelf anywhere, whose artists get their own page', async () => {
      const user = userEvent.setup()
      render(<App />)
      await newShelf(user, 'Watch', 'Directors', 'Artists')
      await user.click(screen.getByRole('button', { name: 'Add item to Directors' }))
      const dialog = screen.getByRole('dialog')
      await user.type(within(dialog).getByLabelText('Name'), 'Hayao Miyazaki')
      await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
      await user.click(screen.getByRole('button', { name: 'Open Hayao Miyazaki' }))
      expect(screen.getByRole('heading', { name: 'Hayao Miyazaki' })).toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Links' })).toBeInTheDocument()
    })
  })

  it('no longer has the temporary speed meter, now the lag is fixed', () => {
    window.history.pushState({}, '', '/?speed')
    render(<App />)
    expect(screen.queryByRole('status', { name: 'Speed meter' })).toBeNull()
    window.history.pushState({}, '', '/')
  })

  describe('warning about something already in the library', () => {
    const title = "Frieren: Beyond Journey's End"

    it('says where the same title already is while adding it again', async () => {
      const user = userEvent.setup()
      render(<App />)
      await addItem(user, 'Animation', title)
      const dialog = await openAddDialog(user, 'Live action')
      expect(within(dialog).queryByText(/You already have/)).toBeNull()
      await user.type(within(dialog).getByLabelText('Title'), 'frieren beyond journeys end')
      expect(within(dialog).getByRole('status')).toHaveTextContent(
        `You already have ${title} on Watch › Animation.`,
      )
    })

    it('opens the one already there from the warning', async () => {
      const user = userEvent.setup()
      render(<App />)
      await addItem(user, 'Animation', title)
      const dialog = await openAddDialog(user, 'Animation')
      await user.type(within(dialog).getByLabelText('Title'), title)
      await user.click(within(dialog).getByRole('button', { name: 'Open it' }))
      expect(screen.queryByRole('dialog', { name: /^Add to/ })).toBeNull()
      expect(screen.getByRole('dialog', { name: title })).toBeInTheDocument()
    })

    it('still adds it if wanted, like the book and the anime of the same story', async () => {
      const user = userEvent.setup()
      render(<App />)
      await addItem(user, 'Animation', title)
      await addItem(user, 'Animation', title)
      expect(screen.getAllByRole('button', { name: `Open ${title}` })).toHaveLength(2)
    })
  })

  it('puts + New shelf and + New section on one line, and Back up and Restore on another', async () => {
    const user = userEvent.setup()
    render(<App />)
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    const addLine = sidebar.querySelector('.sidebar-add-line') as HTMLElement
    expect(within(addLine).getByRole('button', { name: '+ New shelf' })).toBeInTheDocument()
    expect(within(addLine).getByRole('button', { name: '+ New section' })).toBeInTheDocument()

    await user.click(within(addLine).getByRole('button', { name: '+ New shelf' }))
    expect(within(addLine).queryByRole('button', { name: '+ New section' })).toBeNull()
    await user.click(within(addLine).getByRole('button', { name: 'Cancel' }))
    expect(within(addLine).getByRole('button', { name: '+ New section' })).toBeInTheDocument()

    const backupLine = sidebar.querySelector('.sidebar-backup') as HTMLElement
    expect(within(backupLine).getByRole('button', { name: 'Back up library' })).toHaveTextContent(
      /^Back up$/,
    )
    expect(within(backupLine).getByText('Restore', { exact: true })).toBeInTheDocument()
  })

  it('has no preview bar or sample library, only your own library', () => {
    render(<App />)
    expect(screen.queryByRole('region', { name: 'Design preview' })).toBeNull()
    expect(screen.queryByLabelText('Show sample library')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Animation' })).toBeInTheDocument()
  })

  it('offers Favourites in the Sort dropdown, putting a shelf\'s favourites first', async () => {
    const user = userEvent.setup()
    render(<App />)
    for (const title of ['Frieren', 'Arcane', 'Lazarus']) {
      await addItem(user, 'Animation', title)
    }
    await user.click(screen.getByRole('button', { name: 'Add Lazarus to favourites' }))
    await user.selectOptions(screen.getByLabelText('Sort Animation'), 'Favourites')
    const order = within(screen.getByRole('region', { name: 'Animation' }))
      .getAllByRole('button', { name: /^Open / })
      .map((button) => button.getAttribute('aria-label'))
    expect(order).toEqual(['Open Lazarus', 'Open Frieren', 'Open Arcane'])
  })

  it('refuses an item without a title', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addItem(user, 'Animation', '   ')
    expect(screen.getByText('Give it a title.')).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('deletes an item and can undo it', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addItem(user, 'Animation', 'Arcane')
    await user.click(screen.getByRole('button', { name: 'Delete Arcane' }))
    expect(screen.queryByRole('button', { name: 'Delete Arcane' })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(screen.getByRole('button', { name: 'Delete Arcane' })).toBeInTheDocument()
  })

  it('renames a shelf', async () => {
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Live action')
    await user.click(screen.getByRole('button', { name: 'Rename shelf Live action' }))
    const input = screen.getByLabelText('New shelf name')
    await user.clear(input)
    await user.type(input, 'Dramas{Enter}')
    expect(screen.getByRole('heading', { name: 'Dramas' })).toBeInTheDocument()
  })

  it('adds a shelf from the sidebar, under the scroll, and opens it right away', async () => {
    const user = userEvent.setup()
    render(<App />)
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    const shelfSide = document.querySelector('.main-content') as HTMLElement
    expect(within(shelfSide).queryByRole('button', { name: '+ New shelf' })).toBeNull()
    await user.click(within(sidebar).getByRole('button', { name: '+ New shelf' }))
    await user.type(within(sidebar).getByLabelText('New shelf name'), 'Cartoons{Enter}')
    expect(screen.getByRole('heading', { name: 'Cartoons' })).toBeInTheDocument()
    expect(within(sidebar).getByRole('button', { name: /^Cartoons\d/ })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })

  it('adds the first shelf to an empty section from the sidebar', async () => {
    const user = userEvent.setup()
    render(<App />)
    const sidebar = screen.getByRole('navigation', { name: 'Library' })
    await user.click(within(sidebar).getByRole('button', { name: '+ New section' }))
    await user.type(within(sidebar).getByLabelText('New section name'), 'Studios{Enter}')
    await user.click(within(sidebar).getByRole('button', { name: '+ New shelf' }))
    await user.type(within(sidebar).getByLabelText('New shelf name'), 'Ghibli{Enter}')
    expect(screen.getByRole('heading', { name: 'Ghibli' })).toBeInTheDocument()
    expect(within(sidebar).getByRole('button', { name: /^Ghibli\d/ })).toBeInTheDocument()
  })

  it('adds a new section and switches to it', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: '+ New section' }))
    await user.type(screen.getByLabelText('New section name'), 'Studios{Enter}')
    expect(screen.getByRole('heading', { name: 'Studios' })).toBeInTheDocument()
    expect(screen.getByText(/No shelves yet. Add one/)).toBeInTheDocument()
  })

  it('opens an artist page with links and shelves of their own', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await goToShelf(user, 'Artists')

    const dialog = await openAddDialog(user, 'Artists')
    expect(within(dialog).queryByLabelText('Type')).not.toBeInTheDocument()
    expect(within(dialog).queryByLabelText('Status')).not.toBeInTheDocument()
    await user.type(within(dialog).getByLabelText('Name'), 'Kim Jung Gi')
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

    await user.click(screen.getByRole('button', { name: 'Open Kim Jung Gi' }))
    expect(screen.getByRole('heading', { name: 'Kim Jung Gi' })).toBeInTheDocument()

    await user.type(screen.getByLabelText('Link address'), 'https://www.instagram.com/someone')
    await user.click(screen.getByRole('button', { name: 'Add link' }))
    expect(screen.getByRole('link', { name: 'Instagram' })).toHaveAttribute(
      'href',
      'https://www.instagram.com/someone',
    )

    await addItem(user, 'Art books', 'Sketch Collection')
    expect(
      within(screen.getByRole('region', { name: 'Art books' })).getByRole('button', {
        name: 'Delete Sketch Collection',
      }),
    ).toBeInTheDocument()

    unmount()
    render(<App />)
    await goToShelf(user, 'Artists')
    expect(screen.getByText('1 link')).toBeInTheDocument()
  })

  it('rejects a link that is not a web address', async () => {
    const user = userEvent.setup()
    render(<App />)
    await goToShelf(user, 'Artists')
    await addItem(user, 'Artists', 'Someone')
    await user.click(screen.getByRole('button', { name: 'Open Someone' }))
    await user.type(screen.getByLabelText('Link address'), 'instagram')
    await user.click(screen.getByRole('button', { name: 'Add link' }))
    expect(screen.getByText(/starting with https/)).toBeInTheDocument()
  })

  it('warns instead of crashing when saved data is unreadable', () => {
    localStorage.setItem(STORAGE_KEY, 'not json')
    render(<App />)
    expect(screen.getByRole('alert')).toHaveTextContent('could not be read')
    expect(screen.getByRole('heading', { name: 'Animation' })).toBeInTheDocument()
  })
})
