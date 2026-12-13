import { describe, expect, it } from 'vitest'
import { createStarterLibrary, type Library, type Shelf } from './library'
import { STORAGE_KEY, loadLibrary } from './storage'

describe('loadLibrary', () => {
  it('moves items saved by the first version onto the shelf for their type', () => {
    const version1 = {
      sections: [
        {
          id: 'old-section',
          name: 'Watch & Read',
          shelves: [
            {
              id: 'old-shelf',
              name: 'Anime & Shows',
              items: [
                {
                  id: 'lara',
                  title: 'Goodbye Lara',
                  type: 'Anime',
                  status: 'done',
                  coverUrl: 'https://example.com/lara.jpg',
                  link: '',
                },
                {
                  id: 'tutorial',
                  title: 'Some tutorial',
                  type: 'Tutorial',
                  status: 'planned',
                  coverUrl: '',
                  link: '',
                },
              ],
            },
          ],
        },
      ],
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(version1))

    const { library, error } = loadLibrary()

    expect(error).toBeUndefined()
    const watch = library.sections[0]
    const animation = watch.shelves.find((shelf) => shelf.name === 'Animation')
    expect(animation?.items.map((item) => item.title)).toEqual(['Goodbye Lara'])
    const leftovers = watch.shelves.find((shelf) => shelf.name === 'Moved from the old version')
    expect(leftovers?.items.map((item) => item.title)).toEqual(['Some tutorial'])
  })

  it('shortens the second version\'s "Want to …" labels and keeps everything else', () => {
    const version2 = {
      version: 2,
      sections: [
        {
          id: 'watch',
          name: 'Watch',
          kind: 'media',
          statusLabels: { done: 'Watched', planned: 'Want to watch' },
          shelves: [
            {
              id: 'animation',
              name: 'Animation',
              types: ['Anime'],
              filter: 'planned',
              items: [
                {
                  id: 'lara',
                  title: 'Goodbye Lara',
                  type: 'Anime',
                  status: 'done',
                  coverUrl: '',
                  link: '',
                },
              ],
            },
          ],
        },
      ],
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(version2))

    const { library } = loadLibrary()

    expect(library.version).toBe(6)
    expect(library.sections[0].statusLabels).toEqual({ done: 'Watched', planned: 'To watch' })
    expect(library.sections[0].shelves[0].filter).toBe('planned')
    expect(library.sections[0].shelves[0].items[0].title).toBe('Goodbye Lara')
  })

  it('adds the art resource shelves under the artists, keeping the artists', () => {
    const version3 = {
      version: 3,
      sections: [
        {
          id: 'art',
          name: 'Art',
          kind: 'artists',
          statusLabels: { done: 'Done', planned: 'Planned' },
          shelves: [
            {
              id: 'artists',
              name: 'Artists',
              types: [],
              items: [
                {
                  id: 'wlop',
                  title: 'Wlop',
                  coverUrl: '',
                  link: '',
                  profile: { links: [], shelves: [] },
                },
              ],
            },
          ],
        },
      ],
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(version3))

    const { library } = loadLibrary()

    const shelves = library.sections[0].shelves
    expect(shelves.map((shelf) => shelf.name)).toEqual([
      'Artists',
      'Art books',
      'Tutorials',
      'Websites',
      'References',
    ])
    expect(shelves[0].kind).toBe('artists')
    expect(shelves[0].items[0].title).toBe('Wlop')
  })

  it('adds the References shelf to Art and an empty References area to a version 4 library', () => {
    const version4 = {
      version: 4,
      sections: [
        {
          id: 'art',
          name: 'Art',
          kind: 'artists',
          statusLabels: { done: 'Done', planned: 'Planned' },
          shelves: [{ id: 'artists', name: 'Artists', types: [], items: [], kind: 'artists' }],
        },
      ],
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(version4))

    const { library } = loadLibrary()

    expect(library.version).toBe(6)
    expect(library.references).toEqual({ folders: [], images: [] })
    expect(library.sections[0].shelves.map((shelf) => [shelf.name, shelf.kind])).toEqual([
      ['Artists', 'artists'],
      ['References', 'references'],
    ])
  })

  it('folds Play-once and Forever games into AAA games, with genres for both game shelves', () => {
    const game = (id: string, title: string, type?: string) => ({
      id,
      title,
      coverUrl: '',
      link: '',
      status: 'done',
      ...(type === undefined ? {} : { type }),
    })
    const version5 = {
      version: 5,
      references: { folders: [], images: [] },
      sections: [
        {
          id: 'games',
          name: 'Games',
          kind: 'media',
          statusLabels: { done: 'Played', planned: 'To play' },
          shelves: [
            { id: 'forever', name: 'Forever games', types: [], items: [game('mc', 'Minecraft')] },
            {
              id: 'once',
              name: 'Play-once games',
              types: ['Story game', 'Visual novel'],
              items: [game('ddlc', 'Doki Doki', 'Visual novel')],
            },
            {
              id: 'indie',
              name: 'Indie games',
              types: ['Game'],
              items: [game('hk', 'Hollow Knight', 'Game')],
            },
          ],
        },
      ],
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(version5))

    const { library } = loadLibrary()

    expect(library.version).toBe(6)
    const [aaa, indie, ...others] = library.sections[0].shelves
    expect(others).toEqual([])
    const genres = ['FPS', 'Story / Visual novel', 'Gacha', 'Open world', 'RPG']
    expect([aaa.name, aaa.types, aaa.multipleTypes]).toEqual(['AAA games', genres, true])
    expect(aaa.items.map((item) => [item.title, item.types])).toEqual([
      ['Doki Doki', ['Story / Visual novel']],
      ['Minecraft', []],
    ])
    expect([indie.name, indie.types, indie.multipleTypes]).toEqual(['Indie games', genres, true])
    expect(indie.items.map((item) => [item.title, item.types])).toEqual([['Hollow Knight', []]])
  })
})

describe('web novels', () => {
  const novelsOf = (library: Library) =>
    library.sections.flatMap((section) => section.shelves).find((shelf) => shelf.name === 'Novels') as Shelf

  it('starts the Novels shelf with Book and Web novel', () => {
    expect(novelsOf(createStarterLibrary()).types).toEqual(['Book', 'Web novel'])
  })

  it('renames a saved “Light novel” type, and what was tagged with it, to “Web novel”', () => {
    const saved = createStarterLibrary()
    const novels = novelsOf(saved)
    novels.types = ['Book', 'Light novel']
    novels.items = [
      { id: 'princess', title: 'Female General and Eldest Princess', types: ['Light novel'], status: 'planned', coverUrl: '', link: '' },
      { id: 'crier', title: "Crier's War", types: ['Book'], status: 'done', coverUrl: '', link: '' },
    ]
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved))

    const loaded = novelsOf(loadLibrary().library)
    expect(loaded.types).toEqual(['Book', 'Web novel'])
    expect(loaded.items.map((item) => item.types)).toEqual([['Web novel'], ['Book']])
  })
})
