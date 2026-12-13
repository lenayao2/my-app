import { describe, expect, it } from 'vitest'
import {
  createStarterLibrary,
  libraryReducer,
  seriesMatch,
  seriesMatchFromBooks,
  seriesOf,
  shelfCards,
  type Library,
  type LibraryAction,
  type Shelf,
} from './library'

const apply = (library: Library, ...actions: LibraryAction[]) =>
  actions.reduce((current, action) => libraryReducer(current, action), library)

/** The Animation shelf, with the given titles added in order (all watched unless marked). */
function shelfWith(titles: string[], planned: string[] = []): { library: Library; ids: Record<string, string> } {
  let library = createStarterLibrary()
  const shelfId = library.sections[0].shelves[0].id
  for (const title of titles) {
    library = libraryReducer(library, {
      kind: 'addItem',
      shelfId,
      item: { title, coverUrl: '', link: '', status: planned.includes(title) ? 'planned' : 'done' },
    })
  }
  const ids = Object.fromEntries(animation(library).items.map((item) => [item.title, item.id]))
  return { library, ids }
}

const animation = (library: Library): Shelf => library.sections[0].shelves[0]

/** What the shelf shows, as titles: a series shows its name. */
const cardTitles = (shelf: Shelf) =>
  shelfCards(shelf).map((card) => (card.kind === 'series' ? `[${card.series.title}]` : card.item.title))

describe('series on a shelf', () => {
  it('starts a series from two items, named after the one you add to', () => {
    const { library, ids } = shelfWith(['Fairy Tail', 'Frieren', 'Fairy Tail Season 2'])
    const next = apply(library, { kind: 'addToSeries', itemId: ids['Fairy Tail Season 2'], targetId: ids['Fairy Tail'] })
    const [series] = animation(next).series ?? []
    expect(series.title).toBe('Fairy Tail')
    expect(series.entryIds).toEqual([ids['Fairy Tail'], ids['Fairy Tail Season 2']])
    expect(cardTitles(animation(next))).toEqual(['[Fairy Tail]', 'Frieren'])
  })

  it('adds more entries to an existing series, at the end', () => {
    const { library, ids } = shelfWith(['Fairy Tail', 'Fairy Tail Season 2', 'Dragon Cry'])
    let next = apply(library, { kind: 'addToSeries', itemId: ids['Fairy Tail Season 2'], targetId: ids['Fairy Tail'] })
    const seriesId = animation(next).series![0].id
    next = apply(next, { kind: 'addToSeries', itemId: ids['Dragon Cry'], targetId: seriesId })
    expect(animation(next).series![0].entryIds).toEqual([ids['Fairy Tail'], ids['Fairy Tail Season 2'], ids['Dragon Cry']])
    expect(seriesOf(animation(next), ids['Dragon Cry'])?.id).toBe(seriesId)
  })

  it('shows the series card where its first entry was, with progress like "1 / 2"', () => {
    const { library, ids } = shelfWith(['Arcane', 'Fairy Tail', 'Frieren', 'Fairy Tail Season 2'], ['Fairy Tail Season 2'])
    const next = apply(library, { kind: 'addToSeries', itemId: ids['Fairy Tail Season 2'], targetId: ids['Fairy Tail'] })
    expect(cardTitles(animation(next))).toEqual(['Arcane', '[Fairy Tail]', 'Frieren'])
    const card = shelfCards(animation(next))[1]
    expect(card.kind === 'series' && [card.done, card.entries.length]).toEqual([1, 2])
  })

  it('shows a series under a filter when any of its entries matches', () => {
    const { library, ids } = shelfWith(['Fairy Tail', 'Fairy Tail Season 2', 'Frieren'], ['Fairy Tail Season 2'])
    let next = apply(library, { kind: 'addToSeries', itemId: ids['Fairy Tail Season 2'], targetId: ids['Fairy Tail'] })
    const shelfId = animation(next).id
    next = apply(next, { kind: 'setShelfFilter', shelfId, filter: 'planned' })
    expect(cardTitles(animation(next))).toEqual(['[Fairy Tail]'])
    next = apply(next, { kind: 'setShelfFilter', shelfId, filter: 'done' })
    expect(cardTitles(animation(next))).toEqual(['[Fairy Tail]', 'Frieren'])
  })

  it('sorts a series A–Z by its name', () => {
    const { library, ids } = shelfWith(['Zom 100', 'Mob Psycho', 'Bleach'])
    let next = apply(library, { kind: 'addToSeries', itemId: ids['Mob Psycho'], targetId: ids['Zom 100'] })
    next = apply(next, { kind: 'setShelfSort', shelfId: animation(next).id, sort: 'title' })
    expect(cardTitles(animation(next))).toEqual(['Bleach', '[Zom 100]'])
  })

  it('renames a series, reorders its entries, and chooses its cover', () => {
    const { library, ids } = shelfWith(['Fairy Tail', 'Fairy Tail Season 2'])
    let next = apply(library, { kind: 'addToSeries', itemId: ids['Fairy Tail Season 2'], targetId: ids['Fairy Tail'] })
    const seriesId = animation(next).series![0].id
    next = apply(
      next,
      { kind: 'renameSeries', seriesId, title: '  Fairy Tail (all)  ' },
      { kind: 'moveSeriesEntry', seriesId, itemId: ids['Fairy Tail Season 2'], direction: -1 },
      { kind: 'setSeriesCover', seriesId, itemId: ids['Fairy Tail Season 2'] },
    )
    const series = animation(next).series![0]
    expect(series.title).toBe('Fairy Tail (all)')
    expect(series.entryIds).toEqual([ids['Fairy Tail Season 2'], ids['Fairy Tail']])
    expect(series.coverItemId).toBe(ids['Fairy Tail Season 2'])
  })

  it('takes an entry out of its series, and ends a series left with one entry', () => {
    const { library, ids } = shelfWith(['A', 'B', 'C'])
    let next = apply(
      library,
      { kind: 'addToSeries', itemId: ids.B, targetId: ids.A },
      { kind: 'addToSeries', itemId: ids.C, targetId: ids.A },
    )
    next = apply(next, { kind: 'removeFromSeries', itemId: ids.C })
    expect(animation(next).series![0].entryIds).toEqual([ids.A, ids.B])
    expect(animation(next).items.map((item) => item.title)).toEqual(['A', 'B', 'C'])
    next = apply(next, { kind: 'removeFromSeries', itemId: ids.B })
    expect(animation(next).series ?? []).toEqual([])
  })

  it('drops a deleted item from its series', () => {
    const { library, ids } = shelfWith(['A', 'B', 'C'])
    let next = apply(
      library,
      { kind: 'addToSeries', itemId: ids.B, targetId: ids.A },
      { kind: 'addToSeries', itemId: ids.C, targetId: ids.A },
    )
    next = apply(next, { kind: 'deleteItem', itemId: ids.C })
    expect(animation(next).series![0].entryIds).toEqual([ids.A, ids.B])
  })

  it('moves a whole series card when reordering by hand', () => {
    const { library, ids } = shelfWith(['A', 'B', 'X', 'C'])
    let next = apply(library, { kind: 'addToSeries', itemId: ids.C, targetId: ids.A })
    // The series (A, C) shows first; dragging it after X moves both entries.
    next = apply(next, { kind: 'moveItem', itemId: ids.A, targetId: ids.X, position: 'after' })
    expect(cardTitles(animation(next))).toEqual(['B', 'X', '[A]'])
  })
})

describe('suggesting a series for a new title', () => {
  it('matches a title that starts with a series name or a loose item, ignoring capitals and punctuation', () => {
    const { library, ids } = shelfWith(['Fairy Tail', 'Fairy Tail Season 2', 'Frieren'])
    const grouped = apply(library, { kind: 'addToSeries', itemId: ids['Fairy Tail Season 2'], targetId: ids['Fairy Tail'] })
    const seriesId = animation(grouped).series![0].id
    expect(seriesMatch(animation(grouped), 'Fairy Tail: Dragon Cry')).toEqual({ targetId: seriesId, name: 'Fairy Tail' })
    expect(seriesMatch(animation(grouped), 'FAIRY TAIL 100 YEARS QUEST')?.name).toBe('Fairy Tail')
    expect(seriesMatch(animation(grouped), 'Frieren — Season 2')).toEqual({ targetId: ids.Frieren, name: 'Frieren' })
  })

  it('needs a whole-word match, and ignores the same title or nothing typed', () => {
    const { library } = shelfWith(['Arcane'])
    expect(seriesMatch(animation(library), 'Arcanes of Magic')).toBeUndefined()
    expect(seriesMatch(animation(library), 'arcane')).toBeUndefined()
    expect(seriesMatch(animation(library), '')).toBeUndefined()
  })

  it('prefers the longest match', () => {
    const { library, ids } = shelfWith(['Fairy Tail', 'Fairy Tail Zero'])
    expect(seriesMatch(animation(library), 'Fairy Tail Zero OVA')?.targetId).toBe(ids['Fairy Tail Zero'])
  })

  it('adds a new item straight into a series', () => {
    const { library, ids } = shelfWith(['Fairy Tail', 'Fairy Tail Season 2'])
    let next = apply(library, { kind: 'addToSeries', itemId: ids['Fairy Tail Season 2'], targetId: ids['Fairy Tail'] })
    const seriesId = animation(next).series![0].id
    next = apply(next, {
      kind: 'addItem',
      shelfId: animation(next).id,
      item: { title: 'Fairy Tail: Dragon Cry', coverUrl: '', link: '', status: 'done' },
      seriesTargetId: seriesId,
    })
    expect(cardTitles(animation(next))).toEqual(['[Fairy Tail]'])
    expect(animation(next).series![0].entryIds).toHaveLength(3)
  })
})

describe("suggesting a series from a book series' list of books", () => {
  const RED_QUEEN = ['Red Queen', 'Glass Sword', "King's Cage", 'War Storm']

  it('offers the earliest book you have, though no title starts the same', () => {
    const { library, ids } = shelfWith(['Piranesi', "King's Cage", 'Red Queen'])
    expect(seriesMatchFromBooks(animation(library), 'Glass Sword', RED_QUEEN)).toEqual({
      targetId: ids['Red Queen'],
      name: 'Red Queen',
    })
  })

  it('offers a series you already made that holds one of the books', () => {
    const { library, ids } = shelfWith(['Fourth Wing', 'Onyx Storm'])
    const grouped = apply(library, { kind: 'addToSeries', itemId: ids['Onyx Storm'], targetId: ids['Fourth Wing'] })
    const renamed = apply(grouped, { kind: 'renameSeries', seriesId: animation(grouped).series![0].id, title: 'The Empyrean' })
    expect(seriesMatchFromBooks(animation(renamed), 'Iron Flame', ['Fourth Wing', 'Iron Flame', 'Onyx Storm'])).toEqual({
      targetId: animation(renamed).series![0].id,
      name: 'The Empyrean',
    })
  })

  it("offers nothing when none of the series' books are on the shelf, ignoring the book being added", () => {
    const { library } = shelfWith(['Piranesi', 'Glass Sword'])
    expect(seriesMatchFromBooks(animation(library), 'Glass Sword', RED_QUEEN)).toBeUndefined()
  })
})
