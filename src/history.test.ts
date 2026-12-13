import { describe, expect, it } from 'vitest'
import { describeChange, recordEntry, type HistoryEntry } from './history'
import { createStarterLibrary, libraryReducer, type Library } from './library'

const DAY = 24 * 60 * 60 * 1000

/** The starter library with Frieren (watched) and Arcane on the Animation shelf. */
function withShows(): { library: Library; frieren: string; arcane: string; shelfId: string } {
  let library = createStarterLibrary()
  const shelfId = library.sections[0].shelves[0].id
  for (const title of ['Frieren', 'Arcane']) {
    library = libraryReducer(library, {
      kind: 'addItem',
      shelfId,
      item: { title, coverUrl: '', link: '', status: 'planned' },
    })
  }
  const [frieren, arcane] = library.sections[0].shelves[0].items.map((item) => item.id)
  return { library, frieren, arcane, shelfId }
}

describe('describing a change in plain words', () => {
  it('names what changed, using the names from before the change', () => {
    const { library, frieren, arcane, shelfId } = withShows()
    expect(describeChange(library, { kind: 'addItem', shelfId, item: { title: ' Dandadan ', coverUrl: '', link: '' } })).toBe(
      'Added “Dandadan” to “Animation”',
    )
    expect(describeChange(library, { kind: 'deleteItem', itemId: arcane })).toBe('Deleted “Arcane” from “Animation”')
    expect(describeChange(library, { kind: 'setItemStatus', itemId: frieren, status: 'done' })).toBe(
      'Marked “Frieren” as Watched',
    )
    expect(describeChange(library, { kind: 'renameItem', itemId: frieren, title: 'Frieren: Beyond' })).toBe(
      'Renamed “Frieren” to “Frieren: Beyond”',
    )
    expect(describeChange(library, { kind: 'moveItem', itemId: arcane, targetId: frieren, position: 'before' })).toBe(
      'Moved “Arcane” before “Frieren”',
    )
    expect(describeChange(library, { kind: 'renameShelf', shelfId, name: 'Anime' })).toBe(
      'Renamed shelf “Animation” to “Anime”',
    )
    expect(describeChange(library, { kind: 'deleteShelf', shelfId })).toBe('Deleted shelf “Animation” (2 items)')
    expect(describeChange(library, { kind: 'setItemRating', itemId: frieren, rating: 4.5 })).toBe('Rated “Frieren” 4.5 stars')
  })

  it('leaves out view settings like a shelf filter', () => {
    const { library, shelfId } = withShows()
    expect(describeChange(library, { kind: 'setShelfFilter', shelfId, filter: 'done' })).toBeNull()
  })
})

describe('keeping the history', () => {
  it('puts the newest change first', () => {
    const first = recordEntry([], 'Added “Frieren”', 1000)
    const second = recordEntry(first.entries, 'Deleted “Arcane”', 2000)
    expect(second.entries.map((entry) => entry.text)).toEqual(['Deleted “Arcane”', 'Added “Frieren”'])
  })

  it('counts typing in one notes box as one change', () => {
    let entries: HistoryEntry[] = []
    for (const at of [1000, 1100, 1200]) entries = recordEntry(entries, 'Edited notes on “Frieren”', at, 'note:1').entries
    expect(entries).toHaveLength(1)
    expect(entries[0].at).toBe(1200)
  })

  it('forgets changes older than 30 days', () => {
    const old = recordEntry([], 'Added “Frieren”', 0).entries
    const now = recordEntry(old, 'Added “Arcane”', 31 * DAY).entries
    expect(now.map((entry) => entry.text)).toEqual(['Added “Arcane”'])
  })
})
