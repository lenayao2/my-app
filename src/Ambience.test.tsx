import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import App from './App'
import { soundBounds } from './ambience'

describe('soundBounds', () => {
  it('finds where the sound starts and ends, skipping the padding silence', () => {
    const samples = new Float32Array([0, 0, 0.2, -0.3, 0.1, 0, 0])
    expect(soundBounds(samples)).toEqual({ start: 2, end: 5 })
  })
})

/** A stand-in for the browser's sound mixer, recording what the rain does. */
function fakeAudio() {
  const record = { sources: [] as { loop: boolean; length: number }[], states: [] as string[] }
  const param = () => ({ value: 0 })
  class FakeAudioContext {
    state = 'running'
    sampleRate = 8
    destination = {}
    async suspend() {
      this.state = 'suspended'
      record.states.push('suspended')
    }
    async resume() {
      this.state = 'running'
      record.states.push('running')
    }
    async decodeAudioData() {
      // Padding silence at both ends, like a real compressed audio file.
      const samples = new Float32Array([0, 0, 0.2, -0.3, 0.1, 0.4, 0])
      return { length: samples.length, sampleRate: 8, getChannelData: () => samples }
    }
    createBuffer(_channels: number, length: number) {
      const samples = new Float32Array(length)
      return { length, getChannelData: () => samples }
    }
    createBufferSource() {
      const source = {
        buffer: null as { length: number } | null,
        loop: false,
        connect: (next: unknown) => next,
        start: () =>
          record.sources.push({ loop: source.loop, length: source.buffer?.length ?? 0 }),
      }
      return source
    }
    createGain() {
      return { gain: param(), connect: (next: unknown) => next }
    }
  }
  vi.stubGlobal('AudioContext', FakeAudioContext)
  vi.stubGlobal('fetch', async () => ({ arrayBuffer: async () => new ArrayBuffer(8) }))
  return record
}

describe('background rain', () => {
  it('is off at opening, starts when switched on, and loops without the silence', async () => {
    const record = fakeAudio()
    const user = userEvent.setup()
    render(<App />)
    const toggle = screen.getByRole('button', { name: 'Rain sounds' })
    expect(toggle).toHaveAttribute('aria-pressed', 'false')

    // Clicking around the app doesn't start it.
    await user.click(screen.getByRole('heading', { name: 'Watch' }))
    expect(record.sources).toEqual([])

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-pressed', 'true')
    await vi.waitFor(() => expect(record.sources).toEqual([{ loop: true, length: 4 }]))

    // Off pauses it where it is; On carries on from there with the same rain.
    await user.click(toggle)
    await vi.waitFor(() => expect(record.states.at(-1)).toBe('suspended'))
    await user.click(toggle)
    await vi.waitFor(() => expect(record.states.at(-1)).toBe('running'))
    expect(record.sources).toHaveLength(1)
  })
})
