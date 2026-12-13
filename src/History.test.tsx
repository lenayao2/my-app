import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'

type User = ReturnType<typeof userEvent.setup>

async function addToAnimation(user: User, title: string) {
  await user.click(screen.getByRole('button', { name: 'Add item to Animation' }))
  const dialog = screen.getByRole('dialog')
  await user.type(within(dialog).getByLabelText(/^Title/), title)
  await user.click(within(dialog).getByRole('button', { name: 'Add to shelf' }))
}

async function openHistory(user: User) {
  await user.click(screen.getByRole('button', { name: 'History' }))
  return screen.getByRole('dialog', { name: 'History' })
}

const lines = (history: HTMLElement) =>
  within(history)
    .getAllByRole('listitem')
    .map((line) => line.querySelector('.history-text')?.textContent)

describe('the history of changes', () => {
  it('lists every change newest first, and only the latest can be undone', async () => {
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Frieren')
    await user.click(screen.getByRole('button', { name: 'Open Frieren' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Frieren' })).getByRole('button', { name: 'To watch' }))
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await user.click(screen.getByRole('button', { name: 'Delete Frieren' }))

    const history = await openHistory(user)
    expect(lines(history)).toEqual([
      'Deleted “Frieren” from “Animation”',
      'Marked “Frieren” as To watch',
      'Added “Frieren” to “Animation”',
    ])
    expect(within(history).getAllByRole('button', { name: /^Undo/ })).toHaveLength(1)

    await user.click(within(history).getByRole('button', { name: /^Undo/ }))
    expect(screen.getByRole('button', { name: 'Open Frieren' })).toBeInTheDocument()
    expect(within(history).getAllByRole('listitem')[0]).toHaveTextContent('undone')
    expect(within(history).queryByRole('button', { name: /^Undo/ })).toBeNull()
  })

  it("drops the notice's Undo once something else has changed", async () => {
    const user = userEvent.setup()
    render(<App />)
    await addToAnimation(user, 'Frieren')
    await addToAnimation(user, 'Arcane')
    await user.click(screen.getByRole('button', { name: 'Delete Frieren' }))
    expect(within(document.querySelector('.notice') as HTMLElement).getByRole('button', { name: 'Undo' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Rename shelf Animation' }))
    await user.type(screen.getByLabelText('New shelf name'), ' shows{Enter}')
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull()
  })

  it('keeps the history after a refresh, though Undo is gone', async () => {
    const user = userEvent.setup()
    const { unmount } = render(<App />)
    await addToAnimation(user, 'Frieren')
    unmount()
    render(<App />)
    const history = await openHistory(user)
    expect(lines(history)).toEqual(['Added “Frieren” to “Animation”'])
    expect(within(history).queryByRole('button', { name: /^Undo/ })).toBeNull()
  })

  it('shows a friendly line when nothing has changed yet', async () => {
    const user = userEvent.setup()
    render(<App />)
    const history = await openHistory(user)
    expect(within(history).getByText(/Nothing has changed yet/)).toBeInTheDocument()
  })
})

describe('the notice after a change', () => {
  it('stays up while the mouse is over it, then goes after a few seconds', () => {
    vi.useFakeTimers()
    try {
      render(<App />)
      fireEvent.click(screen.getByRole('button', { name: 'Add item to Animation' }))
      fireEvent.change(screen.getByLabelText(/^Title/), { target: { value: 'Frieren' } })
      fireEvent.click(screen.getByRole('button', { name: 'Add to shelf' }))
      const notice = () => document.querySelector('.notice')
      expect(notice()).not.toBeNull()

      fireEvent.mouseEnter(notice()!)
      act(() => vi.advanceTimersByTime(20000))
      expect(notice()).not.toBeNull()

      fireEvent.mouseLeave(notice()!)
      act(() => vi.advanceTimersByTime(7000))
      expect(notice()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })
})
