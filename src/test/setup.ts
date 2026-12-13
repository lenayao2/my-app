import '@testing-library/jest-dom/vitest'
import { IDBFactory } from 'fake-indexeddb'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'
import { aniListPacing, forgetAniListEntries, resetAniListPacing } from '../franchise'

let blobCount = 0

beforeEach(() => {
  // jsdom has no browser image storage (IndexedDB), so each test gets a fresh stand-in.
  globalThis.indexedDB = new IDBFactory()
  // jsdom can't turn files into displayable addresses, so each gets a made-up one.
  URL.createObjectURL = () => `blob:test/${(blobCount += 1)}`
  URL.revokeObjectURL = () => {}
  // AniList is a fake in tests, so its pacing doesn't make tests wait.
  resetAniListPacing()
  aniListPacing.wait = async () => {}
  forgetAniListEntries()
})

afterEach(() => {
  vi.restoreAllMocks()
  cleanup()
  localStorage.clear()
  for (const key of Object.keys(document.documentElement.dataset)) {
    delete document.documentElement.dataset[key]
  }
})
