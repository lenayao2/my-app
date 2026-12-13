import { act, createEvent, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { IDBFactory } from 'fake-indexeddb'
import App from './App'
import { loadImage } from './imageStore'

type User = ReturnType<typeof userEvent.setup>

function imageFile(name: string, type = 'image/png') {
  return new File([`pixels of ${name}`], name, { type })
}

/** Opens Art › References from the sidebar. */
async function openReferences(user: User) {
  const sidebar = screen.getByRole('navigation', { name: 'Library' })
  await user.click(within(sidebar).getByRole('button', { name: 'Art' }))
  await user.click(within(sidebar).getByRole('button', { name: /^References\d/ }))
  return screen.getByRole('region', { name: 'References' })
}

async function newFolder(user: User, page: HTMLElement, name: string) {
  await user.click(within(page).getByRole('button', { name: '+ New folder' }))
  await user.type(within(page).getByLabelText('New folder name'), `${name}{Enter}`)
}

async function openFolder(user: User, page: HTMLElement, name: string) {
  await user.click(within(page).getByRole('button', { name: `Open folder ${name}` }))
}

/** References › Anatomy › Hands, open on Hands. */
async function openHands(user: User) {
  const page = await openReferences(user)
  await newFolder(user, page, 'Anatomy')
  await openFolder(user, page, 'Anatomy')
  await newFolder(user, page, 'Hands')
  await openFolder(user, page, 'Hands')
  return page
}

/**
 * A stand-in for what the browser carries while an image on the page is
 * dragged: like a real browser, it carries the picture as a file too.
 */
function dragData() {
  const data = new Map<string, string>()
  return {
    files: [imageFile('dragged-picture.png')],
    get types() {
      return [...data.keys(), 'Files']
    },
    setData: (type: string, value: string) => data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    effectAllowed: 'all',
    dropEffect: 'none',
  }
}

/** Drags an image card and drops it on a target, as a mouse would. */
function dragImage(image: HTMLElement, target: HTMLElement, { altKey = false } = {}) {
  const dataTransfer = dragData()
  fireEvent.dragStart(image, { dataTransfer })
  for (const make of [createEvent.dragOver, createEvent.drop]) {
    const event = make(target, { dataTransfer })
    // jsdom has no real drag events, so the Option key is set by hand.
    Object.defineProperty(event, 'altKey', { value: altKey })
    fireEvent(target, event)
  }
}

const imageCard = (page: HTMLElement, name: string, action = 'Open') =>
  within(page).getByRole('button', { name: `${action} image ${name}` })

const folderTile = (page: HTMLElement, name: string) =>
  within(page).getByRole('button', { name: `Open folder ${name}` }).closest('li') as HTMLElement

async function upload(user: User, page: HTMLElement, ...names: string[]) {
  const files = names.map((name) => imageFile(name))
  await user.upload(within(page).getByLabelText('Upload images'), files)
}

describe('References', () => {
  it('opens from Art with an empty page that says how to add images', async () => {
    const user = userEvent.setup()
    render(<App />)
    const page = await openReferences(user)
    expect(within(page).getByText(/Drag images here, paste one/)).toBeInTheDocument()
  })

  it('makes folders inside folders, with a path back up, kept after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    let page = await openHands(user)
    const path = within(page).getByRole('navigation', { name: 'Folder path' })
    expect(within(path).getAllByRole('button').map((crumb) => crumb.textContent)).toEqual([
      'References',
      'Anatomy',
    ])
    expect(within(path).getByText('Hands')).toBeInTheDocument()

    await user.click(within(path).getByRole('button', { name: 'References' }))
    expect(within(page).getByRole('button', { name: 'Open folder Anatomy' })).toBeInTheDocument()

    unmount()
    render(<App />)
    page = await openReferences(user)
    await openFolder(user, page, 'Anatomy')
    expect(within(page).getByRole('button', { name: 'Open folder Hands' })).toBeInTheDocument()
  })

  it('uploads images into the open folder, kept after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    let page = await openHands(user)
    await upload(user, page, 'hand1.png', 'hand2.jpg')
    expect(await within(page).findByRole('img', { name: 'hand1.png' })).toBeInTheDocument()
    expect(within(page).getByRole('img', { name: 'hand2.jpg' })).toBeInTheDocument()

    unmount()
    render(<App />)
    page = await openReferences(user)
    await openFolder(user, page, 'Anatomy')
    await openFolder(user, page, 'Hands')
    expect(await within(page).findByRole('img', { name: 'hand1.png' })).toBeInTheDocument()
  })

  it('adds an image pasted with Cmd+V', async () => {
    const user = userEvent.setup()
    render(<App />)
    const page = await openHands(user)
    const paste = createEvent.paste(document)
    Object.defineProperty(paste, 'clipboardData', {
      value: { files: [imageFile('image.png')], items: [] },
    })
    fireEvent(document, paste)
    expect(await within(page).findByRole('img', { name: 'image.png' })).toBeInTheDocument()
  })

  it('adds images dropped onto the page, ignoring other files', async () => {
    const user = userEvent.setup()
    render(<App />)
    const page = await openHands(user)
    fireEvent.drop(page, {
      dataTransfer: {
        files: [imageFile('pose.webp', 'image/webp'), imageFile('notes.txt', 'text/plain')],
        types: ['Files'],
      },
    })
    expect(await within(page).findByRole('img', { name: 'pose.webp' })).toBeInTheDocument()
    expect(within(page).queryByRole('img', { name: 'notes.txt' })).toBeNull()
    expect(screen.getByText(/Only images/)).toBeInTheDocument()
  })

  it('puts one image in a second folder without adding it twice', async () => {
    const user = userEvent.setup()
    render(<App />)
    const page = await openHands(user)
    const path = () => within(page).getByRole('navigation', { name: 'Folder path' })
    await user.click(within(path()).getByRole('button', { name: 'References' }))
    await newFolder(user, page, 'High fantasy')
    await openFolder(user, page, 'Anatomy')
    await openFolder(user, page, 'Hands')
    await upload(user, page, 'ref.png')

    await user.click(await within(page).findByRole('button', { name: 'Open image ref.png' }))
    let dialog = screen.getByRole('dialog', { name: 'ref.png' })
    await user.selectOptions(within(dialog).getByLabelText('Add to folder'), 'High fantasy')
    expect(within(dialog).getByText('Anatomy › Hands')).toBeInTheDocument()
    expect(within(dialog).getByText('High fantasy')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(within(page).getByText('2 folders')).toBeInTheDocument()

    await user.click(within(path()).getByRole('button', { name: 'References' }))
    await openFolder(user, page, 'High fantasy')
    await user.click(await within(page).findByRole('button', { name: 'Open image ref.png' }))
    dialog = screen.getByRole('dialog', { name: 'ref.png' })
    await user.click(within(dialog).getByRole('button', { name: 'Remove from this folder' }))
    expect(within(page).queryByRole('button', { name: 'Open image ref.png' })).toBeNull()

    await user.click(within(path()).getByRole('button', { name: 'References' }))
    await openFolder(user, page, 'Anatomy')
    await openFolder(user, page, 'Hands')
    expect(
      await within(page).findByRole('button', { name: 'Open image ref.png' }),
    ).toBeInTheDocument()
  })

  it('deletes an image everywhere after asking right beside the button', async () => {
    const user = userEvent.setup()
    vi.spyOn(window, 'confirm')
    render(<App />)
    const page = await openHands(user)
    await upload(user, page, 'ref.png')
    await user.click(await within(page).findByRole('button', { name: 'Open image ref.png' }))
    const dialog = screen.getByRole('dialog', { name: 'ref.png' })
    await user.click(within(dialog).getByRole('button', { name: 'Delete image' }))
    expect(within(page).getByRole('button', { name: 'Open image ref.png' })).toBeInTheDocument()
    expect(within(dialog).getByText('Delete everywhere?')).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }))
    expect(window.confirm).not.toHaveBeenCalled()
    expect(within(page).queryByRole('button', { name: 'Open image ref.png' })).toBeNull()
  })

  it('asks beside the button before removing an image from its only folder', async () => {
    const user = userEvent.setup()
    render(<App />)
    const page = await openHands(user)
    await upload(user, page, 'ref.png')
    await user.click(await within(page).findByRole('button', { name: 'Open image ref.png' }))
    const dialog = screen.getByRole('dialog', { name: 'ref.png' })
    await user.click(within(dialog).getByRole('button', { name: 'Remove from this folder' }))
    expect(within(dialog).getByText(/only in this folder/)).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(within(page).getByRole('button', { name: 'Open image ref.png' })).toBeInTheDocument()
  })

  it('deletes a folder and what is in it, and Undo brings the images back', async () => {
    const user = userEvent.setup()
    render(<App />)
    const page = await openHands(user)
    await upload(user, page, 'ref.png')
    await within(page).findByRole('img', { name: 'ref.png' })
    await user.click(within(page).getByRole('button', { name: 'References' }))

    await user.click(within(page).getByRole('button', { name: 'More for Anatomy' }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete folder' }))
    const question = /Delete “Anatomy” and everything in it\?/
    expect(within(page).getByText(question)).toBeInTheDocument()
    await user.click(within(page).getByRole('button', { name: 'Delete' }))
    expect(within(page).queryByRole('button', { name: 'Open folder Anatomy' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Undo' }))
    await openFolder(user, page, 'Anatomy')
    await openFolder(user, page, 'Hands')
    expect(await within(page).findByRole('img', { name: 'ref.png' })).toBeInTheDocument()
  })

  it('renames a folder from its ⋯ menu', async () => {
    const user = userEvent.setup()
    render(<App />)
    const page = await openReferences(user)
    await newFolder(user, page, 'Anatomy')
    await user.click(within(page).getByRole('button', { name: 'More for Anatomy' }))
    await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
    const input = within(page).getByLabelText('Folder name')
    await user.clear(input)
    await user.type(input, 'Figure{Enter}')
    expect(within(page).getByRole('button', { name: 'Open folder Figure' })).toBeInTheDocument()
  })

  describe('dragging images onto folders', () => {
    async function imageAtTopWithFolder(user: User) {
      const page = await openReferences(user)
      await newFolder(user, page, 'Hands')
      await upload(user, page, 'a.png')
      await within(page).findByRole('img', { name: 'a.png' })
      return page
    }

    it('moves an image into a folder it is dropped on, leaving no copy behind', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await imageAtTopWithFolder(user)
      dragImage(imageCard(page, 'a.png'), folderTile(page, 'Hands'))
      expect(within(page).queryByRole('button', { name: 'Open image a.png' })).toBeNull()
      const sidebar = screen.getByRole('navigation', { name: 'Library' })
      expect(within(sidebar).getByRole('button', { name: /^References1$/ })).toBeInTheDocument()
      await openFolder(user, page, 'Hands')
      expect(await within(page).findByRole('img', { name: 'a.png' })).toBeInTheDocument()
    })

    it('adds it to the folder and keeps it here when Option is held', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await imageAtTopWithFolder(user)
      dragImage(imageCard(page, 'a.png'), folderTile(page, 'Hands'), { altKey: true })
      expect(within(page).getByRole('button', { name: 'Open image a.png' })).toBeInTheDocument()
      expect(within(page).getByText('2 folders')).toBeInTheDocument()
    })

    it('moves an image up by dropping it on the folder path', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await imageAtTopWithFolder(user)
      dragImage(imageCard(page, 'a.png'), folderTile(page, 'Hands'))
      await openFolder(user, page, 'Hands')
      const path = within(page).getByRole('navigation', { name: 'Folder path' })
      dragImage(
        await within(page).findByRole('button', { name: 'Open image a.png' }),
        within(path).getByRole('button', { name: 'References' }),
      )
      expect(within(page).queryByRole('button', { name: 'Open image a.png' })).toBeNull()
    })

    it("never adds a copy when one of the page's own images is dropped on the page", async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await imageAtTopWithFolder(user)
      dragImage(imageCard(page, 'a.png'), page)
      // Saving a dropped file takes a moment, so give a copy time to appear.
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)))
      expect(within(page).getAllByRole('button', { name: /^Open image/ })).toHaveLength(1)
    })
  })

  describe('selecting several images', () => {
    async function threeImages(user: User) {
      const page = await openReferences(user)
      await newFolder(user, page, 'Hands')
      await upload(user, page, 'a.png', 'b.png', 'c.png')
      await within(page).findByRole('img', { name: 'c.png' })
      await user.click(within(page).getByRole('button', { name: 'Select' }))
      return page
    }

    it('selects a range with Shift and deletes them after asking beside the button', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await threeImages(user)
      await user.click(within(page).getByRole('button', { name: 'Select image a.png' }))
      await user.keyboard('{Shift>}')
      await user.click(within(page).getByRole('button', { name: 'Select image c.png' }))
      await user.keyboard('{/Shift}')
      const bar = within(page).getByRole('toolbar', { name: 'Selected images' })
      expect(within(bar).getByText('3 selected')).toBeInTheDocument()

      await user.click(within(bar).getByRole('button', { name: 'Delete' }))
      expect(within(bar).getByText('Delete 3 images everywhere?')).toBeInTheDocument()
      await user.click(within(bar).getByRole('button', { name: 'Delete' }))
      expect(within(page).queryByRole('img')).toBeNull()
    })

    it('moves the selected images to another folder', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await threeImages(user)
      await user.click(within(page).getByRole('button', { name: 'Select image a.png' }))
      await user.click(within(page).getByRole('button', { name: 'Select image b.png' }))
      const bar = within(page).getByRole('toolbar', { name: 'Selected images' })
      await user.selectOptions(within(bar).getByLabelText('Move selected to'), 'Hands')
      expect(within(page).getAllByRole('img').map((image) => image.getAttribute('alt'))).toEqual([
        'c.png',
      ])
      await openFolder(user, page, 'Hands')
      expect(await within(page).findByRole('img', { name: 'b.png' })).toBeInTheDocument()
      expect(within(page).getByRole('img', { name: 'a.png' })).toBeInTheDocument()
    })

    it('drags all the selected images onto a folder together', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await threeImages(user)
      await user.click(within(page).getByRole('button', { name: 'Select image a.png' }))
      await user.click(within(page).getByRole('button', { name: 'Select image b.png' }))
      dragImage(imageCard(page, 'a.png', 'Select'), folderTile(page, 'Hands'))
      expect(within(page).getAllByRole('img').map((image) => image.getAttribute('alt'))).toEqual([
        'c.png',
      ])
    })
  })

  describe('details on each image', () => {
    async function openOnlyImage(user: User, page: HTMLElement, name: string) {
      await user.click(await within(page).findByRole('button', { name: `Open image ${name}` }))
      return screen.getByRole('dialog', { name })
    }

    /** Makes a brand-new tag with New tag… in the tag dropdown. */
    async function addNewTag(user: User, dialog: HTMLElement, tag: string) {
      await user.selectOptions(within(dialog).getByLabelText('Add tag'), 'New tag…')
      await user.type(within(dialog).getByLabelText('New tag name'), `${tag}{Enter}`)
    }

    const tagChoices = (dialog: HTMLElement) =>
      within(within(dialog).getByLabelText('Add tag'))
        .getAllByRole('option')
        .map((option) => option.textContent)

    it('keeps a source link, tags, and a note after a reload', async () => {
      const user = userEvent.setup()
      const { unmount } = render(<App />)
      let page = await openReferences(user)
      await upload(user, page, 'ref.png')
      let dialog = await openOnlyImage(user, page, 'ref.png')
      await user.click(within(dialog).getByRole('button', { name: '✎ Add source link' }))
      await user.type(
        within(dialog).getByLabelText('Source link'),
        'https://www.artstation.com/artwork/abc{Enter}',
      )
      await addNewTag(user, dialog, 'hands')
      await addNewTag(user, dialog, 'lighting')
      await user.type(within(dialog).getByLabelText('My notes'), 'Study the knuckles')
      expect(within(dialog).getByText('Saved')).toBeInTheDocument()

      unmount()
      render(<App />)
      page = await openReferences(user)
      dialog = await openOnlyImage(user, page, 'ref.png')
      expect(within(dialog).getByRole('link', { name: 'Open source ↗' })).toHaveAttribute(
        'href',
        'https://www.artstation.com/artwork/abc',
      )
      const tags = within(dialog).getByRole('list', { name: 'Tags' })
      expect(within(tags).getAllByRole('listitem').map((tag) => tag.textContent)).toEqual([
        'hands×',
        'lighting×',
      ])
      expect(within(dialog).getByLabelText('My notes')).toHaveValue('Study the knuckles')
    })

    it('offers tags already used in a dropdown, adding one when picked', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await openReferences(user)
      await upload(user, page, 'a.png', 'b.png')
      let dialog = await openOnlyImage(user, page, 'a.png')
      await addNewTag(user, dialog, 'hands')
      await addNewTag(user, dialog, 'lighting')
      expect(tagChoices(dialog)).toEqual(['+ Add tag…', 'New tag…'])
      await user.click(within(dialog).getByRole('button', { name: 'Close' }))

      dialog = await openOnlyImage(user, page, 'b.png')
      expect(tagChoices(dialog)).toEqual(['+ Add tag…', 'hands', 'lighting', 'New tag…'])
      await user.selectOptions(within(dialog).getByLabelText('Add tag'), 'hands')
      expect(within(dialog).getByRole('list', { name: 'Tags' })).toHaveTextContent('hands×')
      expect(tagChoices(dialog)).toEqual(['+ Add tag…', 'lighting', 'New tag…'])
    })

    it('makes a new tag that joins an existing one with different capitals', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await openReferences(user)
      await upload(user, page, 'a.png', 'b.png')
      let dialog = await openOnlyImage(user, page, 'a.png')
      await addNewTag(user, dialog, 'hands')
      await user.click(within(dialog).getByRole('button', { name: 'Close' }))
      dialog = await openOnlyImage(user, page, 'b.png')
      await addNewTag(user, dialog, 'Hands')
      expect(within(dialog).getByRole('list', { name: 'Tags' })).toHaveTextContent('hands×')
    })

    it('closes the new tag box with Escape, keeping the pop-up open', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await openReferences(user)
      await upload(user, page, 'a.png')
      const dialog = await openOnlyImage(user, page, 'a.png')
      await user.selectOptions(within(dialog).getByLabelText('Add tag'), 'New tag…')
      await user.keyboard('{Escape}')
      expect(within(dialog).queryByLabelText('New tag name')).toBeNull()
      expect(screen.getByRole('dialog', { name: 'a.png' })).toBeInTheDocument()
    })

    it('removes a tag with its ×', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await openReferences(user)
      await upload(user, page, 'ref.png')
      const dialog = await openOnlyImage(user, page, 'ref.png')
      await addNewTag(user, dialog, 'pose')
      await user.click(within(dialog).getByRole('button', { name: 'Remove tag pose' }))
      expect(within(dialog).queryByRole('list', { name: 'Tags' })).toBeNull()
    })

    it("remembers each image's shape once loaded, to hold its space before it loads", async () => {
      const user = userEvent.setup()
      const { unmount } = render(<App />)
      let page = await openReferences(user)
      await upload(user, page, 'tall.png')
      const picture = await within(page).findByRole('img', { name: 'tall.png' })
      Object.defineProperty(picture, 'naturalWidth', { value: 300 })
      Object.defineProperty(picture, 'naturalHeight', { value: 600 })
      fireEvent.load(picture)

      unmount()
      render(<App />)
      page = await openReferences(user)
      expect(imageCard(page, 'tall.png').style.aspectRatio).toBe('300 / 600')
    })

    it('lines Folders up beside Tags, under Source, with notes below them', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await openReferences(user)
      await upload(user, page, 'ref.png')
      const dialog = await openOnlyImage(user, page, 'ref.png')
      const fieldOf = (label: string) =>
        within(dialog).getByText(label, { selector: '.detail-label' }).closest('.detail-field')
      const grid = dialog.querySelector('.reference-dialog-columns') as HTMLElement
      expect([...grid.children]).toEqual([fieldOf('Source'), fieldOf('Tags'), fieldOf('Folders')])
      expect(fieldOf('Tags')).toHaveClass('reference-field-tags')
      expect(fieldOf('Folders')).toHaveClass('reference-field-folders')
      expect(grid.contains(fieldOf('My notes'))).toBe(false)
    })
  })

  describe('finding images by tag', () => {
    /** Tags an image from its large view, making the tag if it's new. */
    async function tagImage(user: User, page: HTMLElement, name: string, ...tags: string[]) {
      await user.click(await within(page).findByRole('button', { name: `Open image ${name}` }))
      const dialog = screen.getByRole('dialog', { name })
      for (const tag of tags) {
        const picker = within(dialog).getByLabelText('Add tag')
        const existing = within(picker)
          .queryAllByRole('option')
          .some((option) => option.textContent === tag)
        if (existing) {
          await user.selectOptions(picker, tag)
        } else {
          await user.selectOptions(picker, 'New tag…')
          await user.type(within(dialog).getByLabelText('New tag name'), `${tag}{Enter}`)
        }
      }
      await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    }

    /** Characters (a.png, c.png) and Places (b.png), each image tagged. */
    async function taggedReferences(user: User) {
      const page = await openReferences(user)
      const top = () =>
        user.click(
          within(within(page).getByRole('navigation', { name: 'Folder path' })).getByRole(
            'button',
            { name: 'References' },
          ),
        )
      await newFolder(user, page, 'Characters')
      await newFolder(user, page, 'Places')
      await openFolder(user, page, 'Characters')
      await upload(user, page, 'a.png', 'c.png')
      await tagImage(user, page, 'a.png', 'hands', 'lighting')
      await tagImage(user, page, 'c.png', 'pose')
      await top()
      await openFolder(user, page, 'Places')
      await upload(user, page, 'b.png')
      await tagImage(user, page, 'b.png', 'hands')
      await top()
      return page
    }

    const shownImages = (page: HTMLElement) =>
      within(page)
        .getAllByRole('img')
        .map((image) => image.getAttribute('alt'))
        .sort()

    it('shows every image with a tag, from all folders, and goes back with the path', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await taggedReferences(user)
      const finder = within(page).getByLabelText('Find by tag')
      expect(within(finder).getAllByRole('option').map((option) => option.textContent)).toEqual([
        'Find by tag…',
        'hands (2)',
        'lighting (1)',
        'pose (1)',
      ])
      await user.selectOptions(finder, 'hands (2)')
      expect(shownImages(page)).toEqual(['a.png', 'b.png'])
      expect(within(page).queryByRole('button', { name: /^Open folder/ })).toBeNull()
      const path = within(page).getByRole('navigation', { name: 'Folder path' })
      expect(path).toHaveTextContent('Tagged: hands')

      await user.click(within(path).getByRole('button', { name: 'References' }))
      expect(within(page).getByRole('button', { name: 'Open folder Places' })).toBeInTheDocument()
    })

    it('narrows down to images with every chosen tag, and widens again with ×', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await taggedReferences(user)
      await user.selectOptions(within(page).getByLabelText('Find by tag'), 'hands (2)')
      await user.selectOptions(within(page).getByLabelText('Find by tag'), 'lighting (1)')
      expect(shownImages(page)).toEqual(['a.png'])

      const chosen = within(page).getByRole('list', { name: 'Chosen tags' })
      await user.click(within(chosen).getByRole('button', { name: 'Stop finding lighting' }))
      expect(shownImages(page)).toEqual(['a.png', 'b.png'])
    })

    it("jumps to a tag's images from a tag in the large view", async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await taggedReferences(user)
      await openFolder(user, page, 'Places')
      await user.click(await within(page).findByRole('button', { name: 'Open image b.png' }))
      const dialog = screen.getByRole('dialog', { name: 'b.png' })
      await user.click(within(dialog).getByRole('button', { name: 'Show images tagged hands' }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(shownImages(page)).toEqual(['a.png', 'b.png'])
    })

    it('offers only what makes sense outside a folder', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await taggedReferences(user)
      await user.selectOptions(within(page).getByLabelText('Find by tag'), 'hands (2)')
      expect(within(page).queryByLabelText('Upload images')).toBeNull()
      expect(within(page).queryByRole('button', { name: '+ New folder' })).toBeNull()
      await user.click(within(page).getByRole('button', { name: 'Select' }))
      const bar = within(page).getByRole('toolbar', { name: 'Selected images' })
      expect(within(bar).queryByLabelText('Move selected to')).toBeNull()
      expect(within(bar).getByLabelText('Add selected to folder')).toBeInTheDocument()

      await user.click(within(bar).getByRole('button', { name: 'Done' }))
      await user.click(await within(page).findByRole('button', { name: 'Open image a.png' }))
      const dialog = screen.getByRole('dialog', { name: 'a.png' })
      expect(within(dialog).queryByRole('button', { name: 'Remove from this folder' })).toBeNull()
    })
  })

  describe('backups', () => {
    it('restores reference images into a browser that never had them', async () => {
      const user = userEvent.setup()
      vi.spyOn(window, 'confirm').mockReturnValue(true)
      let backup: Blob | undefined
      URL.createObjectURL = (file: Blob | MediaSource) => {
        if (file instanceof Blob && file.type === 'application/json') backup = file
        return 'blob:test/backup'
      }
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
      const { unmount } = render(<App />)
      const page = await openReferences(user)
      await upload(user, page, 'ref.png')
      await within(page).findByRole('img', { name: 'ref.png' })
      const saved = JSON.parse(localStorage.getItem('art-library') ?? '{}')
      const imageId: string = saved.references.images[0].id
      await user.click(screen.getByRole('button', { name: 'Back up library' }))
      await vi.waitFor(() => expect(backup).toBeDefined())
      unmount()

      // A browser that has never seen this library, like a Private Window.
      localStorage.clear()
      globalThis.indexedDB = new IDBFactory()
      expect(await loadImage(imageId)).toBeUndefined()

      render(<App />)
      const file = new File([await (backup as Blob).text()], 'backup.json', {
        type: 'application/json',
      })
      await user.upload(screen.getByLabelText('Restore from backup'), file)
      await vi.waitFor(async () => {
        const restored = await loadImage(imageId)
        expect(await restored?.text()).toBe('pixels of ref.png')
      })
      const restoredPage = await openReferences(user)
      expect(await within(restoredPage).findByRole('img', { name: 'ref.png' })).toBeInTheDocument()
    })

    it('no longer warns that backups leave out reference images', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await openReferences(user)
      await upload(user, page, 'ref.png')
      await within(page).findByRole('img', { name: 'ref.png' })
      expect(screen.queryByText(/Backups don’t include reference images/)).toBeNull()
    })
  })

  describe('all images, and jumping to where an image is', () => {
    /** a.png in Characters, then b.png in Places, back at the top of References. */
    async function twoFolders(user: User) {
      const page = await openReferences(user)
      const top = () =>
        user.click(
          within(within(page).getByRole('navigation', { name: 'Folder path' })).getByRole(
            'button',
            { name: 'References' },
          ),
        )
      await newFolder(user, page, 'Characters')
      await newFolder(user, page, 'Places')
      await openFolder(user, page, 'Characters')
      await upload(user, page, 'a.png')
      await within(page).findByRole('img', { name: 'a.png' })
      await top()
      await openFolder(user, page, 'Places')
      await upload(user, page, 'b.png')
      await within(page).findByRole('img', { name: 'b.png' })
      await top()
      return page
    }

    const shownInOrder = (page: HTMLElement) =>
      within(page)
        .getAllByRole('img')
        .map((image) => image.getAttribute('alt'))

    it('shows every image from all folders, newest first, with the path back', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await twoFolders(user)
      await user.click(within(page).getByRole('button', { name: 'Open all images' }))
      expect(shownInOrder(page)).toEqual(['b.png', 'a.png'])
      const path = within(page).getByRole('navigation', { name: 'Folder path' })
      expect(path).toHaveTextContent('All images')
      expect(within(page).queryByLabelText('Upload images')).toBeNull()

      await user.click(within(path).getByRole('button', { name: 'References' }))
      expect(within(page).getByRole('button', { name: 'Open folder Places' })).toBeInTheDocument()
    })

    it('sorts by the images opened most recently', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await twoFolders(user)
      await user.click(within(page).getByRole('button', { name: 'Open all images' }))
      await user.click(within(page).getByRole('button', { name: 'Open image a.png' }))
      await user.click(
        within(screen.getByRole('dialog', { name: 'a.png' })).getByRole('button', {
          name: 'Close',
        }),
      )
      await user.selectOptions(within(page).getByLabelText('Sort all images'), 'Recently opened')
      expect(shownInOrder(page)).toEqual(['a.png', 'b.png'])
    })

    it("jumps from an image to the folder it's in", async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await twoFolders(user)
      await user.click(within(page).getByRole('button', { name: 'Open all images' }))
      await user.click(within(page).getByRole('button', { name: 'Open image b.png' }))
      const dialog = screen.getByRole('dialog', { name: 'b.png' })
      await user.click(within(dialog).getByRole('button', { name: 'Go to folder Places' }))
      expect(screen.queryByRole('dialog')).toBeNull()
      const path = within(page).getByRole('navigation', { name: 'Folder path' })
      expect(path).toHaveTextContent('Places')
      expect(path).not.toHaveTextContent('All images')
      expect(shownInOrder(page)).toEqual(['b.png'])
    })
  })

  describe('renaming images', () => {
    it('renames an image in its large view, kept after a reload and found by search', async () => {
      const user = userEvent.setup()
      const { unmount } = render(<App />)
      let page = await openReferences(user)
      await upload(user, page, 'IMG_4521.png')
      await user.click(await within(page).findByRole('button', { name: 'Open image IMG_4521.png' }))
      let dialog = screen.getByRole('dialog', { name: 'IMG_4521.png' })
      await user.click(within(dialog).getByRole('button', { name: 'Rename image IMG_4521.png' }))
      const box = within(dialog).getByLabelText('New image name')
      await user.clear(box)
      await user.type(box, 'Elf archer outfit{Enter}')
      dialog = screen.getByRole('dialog', { name: 'Elf archer outfit' })
      await user.click(within(dialog).getByRole('button', { name: 'Close' }))
      expect(imageCard(page, 'Elf archer outfit')).toBeInTheDocument()

      unmount()
      render(<App />)
      page = await openReferences(user)
      expect(imageCard(page, 'Elf archer outfit')).toBeInTheDocument()
      await user.keyboard('/')
      const search = screen.getByRole('dialog', { name: 'Search your library' })
      await user.type(within(search).getByLabelText('Search your library'), 'elf')
      expect(within(search).getByRole('button', { name: /^Elf archer outfit/ })).toBeInTheDocument()
    })

    it('keeps the old name when the new one is left empty', async () => {
      const user = userEvent.setup()
      render(<App />)
      const page = await openReferences(user)
      await upload(user, page, 'ref.png')
      await user.click(await within(page).findByRole('button', { name: 'Open image ref.png' }))
      const dialog = screen.getByRole('dialog', { name: 'ref.png' })
      await user.click(within(dialog).getByRole('button', { name: 'Rename image ref.png' }))
      await user.clear(within(dialog).getByLabelText('New image name'))
      await user.keyboard('{Enter}')
      expect(screen.getByRole('dialog', { name: 'ref.png' })).toBeInTheDocument()
    })
  })

  describe('finding by colour', () => {
    /** a.png (mostly blue) in Characters and b.png (mostly red) in Places, colours known. */
    async function colourfulImages(user: User) {
      const { unmount } = render(<App />)
      const page = await openReferences(user)
      const top = () =>
        user.click(
          within(within(page).getByRole('navigation', { name: 'Folder path' })).getByRole(
            'button',
            { name: 'References' },
          ),
        )
      await newFolder(user, page, 'Characters')
      await newFolder(user, page, 'Places')
      await openFolder(user, page, 'Characters')
      await upload(user, page, 'a.png')
      await within(page).findByRole('img', { name: 'a.png' })
      await top()
      await openFolder(user, page, 'Places')
      await upload(user, page, 'b.png')
      await within(page).findByRole('img', { name: 'b.png' })
      unmount()

      // The test browser can't look at pictures, so their colours are saved here instead.
      const saved = JSON.parse(localStorage.getItem('art-library') ?? '{}')
      const colours: Record<string, unknown[]> = {
        'a.png': [
          { family: 'blue', share: 0.7, hex: '#1428c8' },
          { family: 'white', share: 0.2, hex: '#f0f0f0' },
        ],
        'b.png': [{ family: 'red', share: 0.8, hex: '#d21414' }],
      }
      for (const image of saved.references.images) image.colours = colours[image.name]
      localStorage.setItem('art-library', JSON.stringify(saved))
      render(<App />)
      return openReferences(user)
    }

    const shown = (page: HTMLElement) =>
      within(page)
        .queryAllByRole('img')
        .map((image) => image.getAttribute('alt'))

    /** Opens the Find by colour pop-down and picks a colour. */
    async function findColour(user: User, page: HTMLElement, name: string) {
      await user.click(within(page).getByRole('button', { name: /^Find by colour/ }))
      const swatches = within(page).getByRole('group', { name: 'Find by colour' })
      await user.click(within(swatches).getByRole('button', { name }))
    }

    it('keeps the swatches tucked away until Find by colour is clicked', async () => {
      const user = userEvent.setup()
      const page = await colourfulImages(user)
      expect(within(page).queryByRole('group', { name: 'Find by colour' })).toBeNull()
      const toggle = within(page).getByRole('button', { name: /^Find by colour/ })
      expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await user.click(toggle)
      expect(within(page).getByRole('group', { name: 'Find by colour' })).toBeInTheDocument()
      await user.keyboard('{Escape}')
      expect(within(page).queryByRole('group', { name: 'Find by colour' })).toBeNull()
    })

    it('shows the images where a colour stands out, from every folder', async () => {
      const user = userEvent.setup()
      const page = await colourfulImages(user)
      await findColour(user, page, 'Blue')
      expect(await within(page).findByRole('img', { name: 'a.png' })).toBeInTheDocument()
      expect(shown(page)).toEqual(['a.png'])
      const path = within(page).getByRole('navigation', { name: 'Folder path' })
      expect(path).toHaveTextContent('Colour: Blue')
      expect(within(page).queryByRole('group', { name: 'Find by colour' })).toBeNull()
      expect(within(page).getByRole('button', { name: /^Find by colour/ })).toHaveTextContent(
        'Blue',
      )

      await user.click(within(path).getByRole('button', { name: 'References' }))
      expect(within(page).getByRole('button', { name: 'Open folder Places' })).toBeInTheDocument()
    })

    it("finds other images from one of an image's colour dots", async () => {
      const user = userEvent.setup()
      const page = await colourfulImages(user)
      await findColour(user, page, 'White')
      await user.click(await within(page).findByRole('button', { name: 'Open image a.png' }))
      const dialog = screen.getByRole('dialog', { name: 'a.png' })
      const dots = within(dialog).getByRole('group', { name: 'Main colours' })
      const labels = within(dots)
        .getAllByRole('button')
        .map((dot) => dot.getAttribute('aria-label'))
      expect(labels).toEqual(['Find Blue images', 'Find White images'])
      await user.click(within(dots).getByRole('button', { name: 'Find Blue images' }))
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(within(page).getByRole('navigation', { name: 'Folder path' })).toHaveTextContent(
        'Colour: Blue',
      )
    })
  })
})
