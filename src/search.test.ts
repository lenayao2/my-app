import { describe, expect, it } from 'vitest'
import {
  ROOT_FOLDER_ID,
  createArtistProfile,
  createStarterLibrary,
  libraryReducer,
  type Library,
} from './library'
import { searchLibrary } from './search'

/** Frieren and Pokémon on Animation, an artist with an art book, and a tagged reference. */
function sampleLibrary(): Library {
  let library = createStarterLibrary()
  const shelfId = (sectionName: string, shelfName: string) =>
    library.sections
      .find((section) => section.name === sectionName)
      ?.shelves.find((shelf) => shelf.name === shelfName)?.id ?? ''
  const add = (shelf: string, title: string, extra = {}) => {
    library = libraryReducer(library, {
      kind: 'addItem',
      shelfId: shelf,
      item: { title, coverUrl: '', link: '', ...extra },
    })
  }
  add(shelfId('Watch', 'Animation'), 'Frieren', { note: 'Rewatch the festival episode' })
  add(shelfId('Watch', 'Animation'), 'Pokémon')
  add(shelfId('Watch', 'Animation'), "Young Ladies Don't Play Fighting Games", {
    link: 'https://www.crunchyroll.com/series/G1XHJV0X9',
  })
  add(shelfId('Art', 'Artists'), 'Kim Jung Gi', { profile: createArtistProfile() })
  const artist = library.sections.find((section) => section.name === 'Art')?.shelves[0].items[0]
  add(artist?.profile?.shelves[0].id ?? '', 'Sketch Collection')
  library = libraryReducer(library, {
    kind: 'addReferenceImages',
    folderId: ROOT_FOLDER_ID,
    images: [{ id: 'img', name: 'pose-study.png', addedAt: 1 }],
  })
  library = libraryReducer(library, { kind: 'addReferenceTag', imageId: 'img', tag: 'hands' })
  library = libraryReducer(library, {
    kind: 'addReferenceImages',
    folderId: ROOT_FOLDER_ID,
    images: [{ id: 'img2', name: 'elf-archer.png', addedAt: 2 }],
  })
  library = libraryReducer(library, {
    kind: 'updateReferenceImage',
    imageId: 'img2',
    changes: {
      sourceUrl: 'https://www.artstation.com/artwork/abc123',
      note: 'Study the knuckles and the pose of the bow arm',
    },
  })
  return library
}

const found = (library: Library, query: string) =>
  searchLibrary(library, query).map((result) => [result.title, result.where])

describe('searchLibrary', () => {
  it('finds any part of a title, ignoring capitals and accents, with where it lives', () => {
    const library = sampleLibrary()
    expect(found(library, 'FRI')).toEqual([['Frieren', 'Watch › Animation']])
    expect(found(library, 'pokemon')).toEqual([['Pokémon', 'Watch › Animation']])
  })

  it('finds artists and the things on their pages', () => {
    const library = sampleLibrary()
    expect(found(library, 'kim')).toEqual([['Kim Jung Gi', 'Art › Artists']])
    expect(found(library, 'sketch')).toEqual([
      ['Sketch Collection', 'Art › Artists › Kim Jung Gi › Art books'],
    ])
  })

  it('finds reference images by name or tag', () => {
    const library = sampleLibrary()
    expect(found(library, 'hands')).toEqual([['pose-study.png', 'References']])
    expect(found(library, 'pose-st')).toEqual([['pose-study.png', 'References']])
  })

  it('finds nothing for an empty search', () => {
    expect(searchLibrary(sampleLibrary(), '  ')).toEqual([])
  })

  /** What was found, and why, for results found only in a note or source. */
  const because = (library: Library, query: string) =>
    searchLibrary(library, query).map((result) => [result.title, result.because])

  it('finds references by their source link, saying so', () => {
    expect(because(sampleLibrary(), 'artstation')).toEqual([
      ['elf-archer.png', 'Source: artstation.com'],
    ])
  })

  it('finds references and items by their notes, showing the matching part', () => {
    const library = sampleLibrary()
    expect(because(library, 'knuckles')).toEqual([
      ['elf-archer.png', 'Note: “Study the knuckles and the pose of the bow…”'],
    ])
    expect(because(library, 'festival')).toEqual([
      ['Frieren', 'Note: “Rewatch the festival episode”'],
    ])
  })

  it('puts name matches before matches found only in notes or sources', () => {
    expect(because(sampleLibrary(), 'pose')).toEqual([
      ['pose-study.png', undefined],
      ['elf-archer.png', 'Note: “…knuckles and the pose of the bow arm”'],
    ])
  })

  it("finds items by their link's site, saying so", () => {
    expect(because(sampleLibrary(), 'crunchy')).toEqual([
      ["Young Ladies Don't Play Fighting Games", 'Link: crunchyroll.com'],
    ])
  })
})
