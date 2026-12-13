import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { loadImage } from './imageStore'

type User = ReturnType<typeof userEvent.setup>

const picture = (name = 'my-cover.png') =>
  new File([`pixels of ${name}`], name, { type: 'image/png' })

async function openAddToAnimation(user: User) {
  await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
  return screen.getByRole('dialog')
}

/** The id of the uploaded cover saved for an item, read from the saved library. */
function savedCoverId(title: string): string | undefined {
  const library = JSON.parse(localStorage.getItem('art-library') ?? '{}')
  return library.sections[0].shelves[0].items.find(
    (item: { title: string }) => item.title === title,
  )?.coverImageId
}

describe('your own cover pictures', () => {
  it('uploads a cover in the add form, shown on the shelf and kept after a reload', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    const dialog = await openAddToAnimation(user)
    await user.type(within(dialog).getByLabelText('Title'), 'Arcane')
    await user.upload(within(dialog).getByLabelText('Upload cover image'), picture())
    expect(await within(dialog).findByRole('img', { name: 'Preview' })).toBeInTheDocument()
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
    expect(await screen.findByRole('img', { name: 'Cover of Arcane' })).toBeInTheDocument()

    unmount()
    render(<App />)
    expect(await screen.findByRole('img', { name: 'Cover of Arcane' })).toBeInTheDocument()
    const stored = await loadImage(savedCoverId('Arcane') ?? '')
    expect(await stored?.text()).toBe('pixels of my-cover.png')
  })

  it('takes a picture dropped onto the preview', async () => {
    const user = userEvent.setup()
    render(<App />)
    const dialog = await openAddToAnimation(user)
    fireEvent.drop(within(dialog).getByTestId('cover-drop'), {
      dataTransfer: { files: [picture()], types: ['Files'] },
    })
    expect(await within(dialog).findByRole('img', { name: 'Preview' })).toBeInTheDocument()
  })

  it("replaces a cover link with an uploaded picture from the item's pop-up", async () => {
    const user = userEvent.setup()
    render(<App />)
    let dialog = await openAddToAnimation(user)
    await user.type(within(dialog).getByLabelText('Title'), 'Arcane')
    await user.type(within(dialog).getByLabelText(/Cover image link/), 'https://example.com/a.jpg')
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
    await user.click(screen.getByRole('button', { name: 'Open Arcane' }))
    dialog = screen.getByRole('dialog', { name: 'Arcane' })

    await user.upload(within(dialog).getByLabelText('Upload cover image'), picture())
    await vi.waitFor(() =>
      expect(within(dialog).getByRole('img', { name: 'Cover of Arcane' })).toHaveAttribute(
        'src',
        expect.stringMatching(/^blob:/),
      ),
    )

    await user.click(within(dialog).getByRole('button', { name: 'Remove picture' }))
    expect(within(dialog).queryByRole('img', { name: 'Cover of Arcane' })).toBeNull()
    expect(savedCoverId('Arcane')).toBeUndefined()
  })

  it('keeps cover pictures when the app tidies stored files at start-up', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    const dialog = await openAddToAnimation(user)
    await user.type(within(dialog).getByLabelText('Title'), 'Arcane')
    await user.upload(within(dialog).getByLabelText('Upload cover image'), picture())
    await within(dialog).findByRole('img', { name: 'Preview' })
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
    unmount()

    render(<App />)
    // Give the start-up tidy-up time to run.
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(await loadImage(savedCoverId('Arcane') ?? '')).toBeDefined()
  })

  it('includes cover pictures in backups', async () => {
    const user = userEvent.setup()
    let backup: Blob | undefined
    URL.createObjectURL = (file: Blob | MediaSource) => {
      if (file instanceof Blob && file.type === 'application/json') backup = file
      return 'blob:test/file'
    }
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<App />)
    const dialog = await openAddToAnimation(user)
    await user.type(within(dialog).getByLabelText('Title'), 'Arcane')
    await user.upload(within(dialog).getByLabelText('Upload cover image'), picture())
    await within(dialog).findByRole('img', { name: 'Preview' })
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
    await user.click(screen.getByRole('button', { name: 'Back up library' }))
    await vi.waitFor(() => expect(backup).toBeDefined())
    const saved = JSON.parse(await (backup as Blob).text())
    expect(Object.keys(saved.images)).toContain(savedCoverId('Arcane'))
  })

  describe("an artist's picture", () => {
    async function openNewArtist(user: User) {
      const sidebar = screen.getByRole('navigation', { name: 'Library' })
      await user.click(within(sidebar).getByRole('button', { name: 'Art' }))
      await user.click(screen.getByRole('button', { name: 'Add item to Artists' }))
      const dialog = screen.getByRole('dialog')
      await user.type(within(dialog).getByLabelText('Name'), 'Kim Jung Gi')
      await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
      await user.click(screen.getByRole('button', { name: 'Open Kim Jung Gi' }))
    }

    it('uploads a picture from their page, kept after a reload', async () => {
      const user = userEvent.setup()
      const { unmount } = render(<App />)
      await openNewArtist(user)
      await user.upload(screen.getByLabelText('Upload picture'), picture('kjg.png'))
      expect(await screen.findByRole('img', { name: 'Picture of Kim Jung Gi' })).toHaveAttribute(
        'src',
        expect.stringMatching(/^blob:/),
      )

      unmount()
      render(<App />)
      const sidebar = screen.getByRole('navigation', { name: 'Library' })
      await user.click(within(sidebar).getByRole('button', { name: 'Art' }))
      expect(await screen.findByRole('img', { name: 'Cover of Kim Jung Gi' })).toBeInTheDocument()
    })

    it('takes a picture dropped on it, a picture link, and Remove picture', async () => {
      const user = userEvent.setup()
      render(<App />)
      await openNewArtist(user)
      fireEvent.drop(screen.getByTestId('artist-picture-drop'), {
        dataTransfer: { files: [picture('kjg.png')], types: ['Files'] },
      })
      expect(await screen.findByRole('img', { name: 'Picture of Kim Jung Gi' })).toBeInTheDocument()

      await user.click(screen.getByRole('button', { name: '✎ Picture link' }))
      await user.type(screen.getByLabelText('Picture link'), 'https://example.com/kjg.jpg{Enter}')
      expect(screen.getByRole('img', { name: 'Picture of Kim Jung Gi' })).toHaveAttribute(
        'src',
        'https://example.com/kjg.jpg',
      )

      await user.click(screen.getByRole('button', { name: 'Remove picture' }))
      expect(screen.queryByRole('img', { name: 'Picture of Kim Jung Gi' })).toBeNull()
    })
  })

  it('shows a shelf-sized copy of a big cover, and the full one in its pop-up', async () => {
    const user = userEvent.setup()
    render(<App />)
    const full = 'https://static.tvmaze.com/uploads/images/original_untouched/548/1371406.jpg'
    const dialog = await openAddToAnimation(user)
    await user.type(within(dialog).getByLabelText('Title'), 'Severance')
    await user.type(within(dialog).getByLabelText(/Cover image link/), full)
    await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))

    const onShelf = screen.getByRole('img', { name: 'Cover of Severance' })
    expect(onShelf).toHaveAttribute(
      'src',
      'https://static.tvmaze.com/uploads/images/medium_portrait/548/1371406.jpg',
    )
    expect(onShelf).toHaveAttribute('loading', 'lazy')
    expect(onShelf).toHaveAttribute('decoding', 'async')

    // The pop-up opens straight away with the small copy, then swaps in the full one once loaded.
    await user.click(screen.getByRole('button', { name: 'Open Severance' }))
    const popUp = screen.getByRole('dialog', { name: 'Severance' })
    const cover = within(popUp).getByRole('img', { name: 'Cover of Severance' })
    expect(cover).toHaveAttribute(
      'src',
      'https://static.tvmaze.com/uploads/images/medium_portrait/548/1371406.jpg',
    )
    fireEvent.load(popUp.querySelector(`img[src="${full}"]`) as HTMLImageElement)
    expect(within(popUp).getByRole('img', { name: 'Cover of Severance' })).toHaveAttribute(
      'src',
      full,
    )
  })
})
