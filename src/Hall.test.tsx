import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import type { HallSceneProps } from './hall/HallScene'

// Tests can't draw 3D, so the room is swapped for one button per book.
vi.mock('./hall/HallScene', () => ({
  default: ({ plan, onPickBook }: HallSceneProps) => (
    <div>
      {plan.books.map((book) => (
        <button key={book.itemId} type="button" onClick={() => onPickBook(book.itemId)}>
          Book: {book.title}
        </button>
      ))}
    </div>
  ),
}))

/** A stand-in for the browser capturing the mouse, which jsdom can't do. */
let capturedBy: Element | null = null
function setCaptured(element: Element | null) {
  capturedBy = element
  document.dispatchEvent(new Event('pointerlockchange'))
}

beforeEach(() => {
  capturedBy = null
  Object.defineProperty(document, 'pointerLockElement', {
    configurable: true,
    get: () => capturedBy,
  })
  Element.prototype.requestPointerLock = vi.fn(function (this: Element) {
    setCaptured(this)
    return Promise.resolve()
  })
  document.exitPointerLock = vi.fn(() => setCaptured(null))
})

/** What happens when Esc (or switching apps) makes the browser let go of the mouse. */
function browserLetsGo() {
  act(() => setCaptured(null))
}

type User = ReturnType<typeof userEvent.setup>

async function addToAnimation(user: User, title: string) {
  await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
  const dialog = screen.getByRole('dialog')
  await user.type(within(dialog).getByLabelText(/^Title/), title)
  await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
}

const hall = () => screen.queryByRole('region', { name: 'Walk-in library' })

describe('walking into the library', () => {
  it('opens the 3D hall with the Watch books, looking around straight away', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Frieren')
    await user.click(screen.getByRole('button', { name: 'Walk in' }))

    expect(await within(hall()!).findByRole('button', { name: 'Book: Frieren' })).toBeInTheDocument()
    expect(document.pointerLockElement).not.toBeNull()
    expect(within(hall()!).getByText('Esc or Q to leave')).toBeInTheDocument()
    expect(within(hall()!).queryByRole('button', { name: 'Leave' })).toBeNull()
  })

  it('leaves with Q', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Frieren')
    await user.click(screen.getByRole('button', { name: 'Walk in' }))
    await user.keyboard('q')
    expect(hall()).toBeNull()
    expect(document.pointerLockElement).toBeNull()
    expect(screen.getByRole('button', { name: 'Open Frieren' })).toBeInTheDocument()
  })

  it('leaves when Esc lets go of the mouse', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Walk in' }))
    browserLetsGo()
    await waitFor(() => expect(hall()).toBeNull())
  })

  it('waits with "Click to continue" after switching to another app, instead of leaving', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Walk in' }))
    vi.spyOn(document, 'hasFocus').mockReturnValue(false)
    browserLetsGo()
    const resume = await within(hall()!).findByRole('button', { name: 'Click to continue' })
    expect(within(hall()!).getByRole('button', { name: 'Leave' })).toBeInTheDocument()

    vi.spyOn(document, 'hasFocus').mockReturnValue(true)
    await user.click(resume)
    expect(document.pointerLockElement).not.toBeNull()
    expect(within(hall()!).queryByRole('button', { name: 'Click to continue' })).toBeNull()
  })

  it('shows "Click to continue" when the browser refuses to capture the mouse, instead of leaving', async () => {
    // Browsers report a refusal as a change (to nothing captured) and then an error.
    Element.prototype.requestPointerLock = vi.fn(() => {
      document.dispatchEvent(new Event('pointerlockchange'))
      document.dispatchEvent(new Event('pointerlockerror'))
      return Promise.reject(new Error('refused'))
    })
    const user = userEvent.setup()
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Walk in' }))
    expect(await within(hall()!).findByRole('button', { name: 'Click to continue' })).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(hall()).not.toBeNull()
  })

  it("frees the mouse for a book's pop-up, and goes back to looking around after closing it", async () => {
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Frieren')
    await user.click(screen.getByRole('button', { name: 'Walk in' }))
    await user.click(await screen.findByRole('button', { name: 'Book: Frieren' }))

    const popUp = screen.getByRole('dialog', { name: 'Frieren' })
    expect(document.pointerLockElement).toBeNull()
    expect(hall()).not.toBeNull()

    await user.click(within(popUp).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog', { name: 'Frieren' })).toBeNull()
    expect(document.pointerLockElement).not.toBeNull()
    expect(hall()).not.toBeNull()
  })
})
