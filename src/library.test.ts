import { describe, expect, it } from 'vitest'
import {
  ROOT_FOLDER_ID,
  findSameTitle,
  usedImageIds,
  imagesWithTags,
  tagCounts,
  createArtistProfile,
  createStarterLibrary,
  findItem,
  isWebUrl,
  libraryReducer,
  platformName,
  stampMissingDates,
  visibleItems,
  type Library,
  type Shelf,
} from './library'

function libraryWithOneItem(): { library: Library; shelfId: string; itemId: string } {
  const starter = createStarterLibrary()
  const shelfId = starter.sections[0].shelves[0].id
  const library = libraryReducer(starter, {
    kind: 'addItem',
    shelfId,
    item: { title: '  Frieren ', type: 'Anime', status: 'planned', coverUrl: '', link: '' },
  })
  return { library, shelfId, itemId: library.sections[0].shelves[0].items[0].id }
}

function libraryWithArtist(): { library: Library; artistId: string } {
  const starter = createStarterLibrary()
  const artistShelf = starter.sections[3].shelves[0]
  const library = libraryReducer(starter, {
    kind: 'addItem',
    shelfId: artistShelf.id,
    item: { title: 'Someone', coverUrl: '', link: '', profile: createArtistProfile() },
  })
  return { library, artistId: library.sections[3].shelves[0].items[0].id }
}

describe('libraryReducer', () => {
  it('adds an item with a trimmed title to the right shelf only', () => {
    const { library } = libraryWithOneItem()
    expect(library.sections[0].shelves[0].items.map((item) => item.title)).toEqual(['Frieren'])
    expect(library.sections[0].shelves[1].items).toEqual([])
  })

  it('changes an item from planned to done', () => {
    const { library, itemId } = libraryWithOneItem()
    const changed = libraryReducer(library, { kind: 'setItemStatus', itemId, status: 'done' })
    expect(changed.sections[0].shelves[0].items[0].status).toBe('done')
  })

  it('deletes a shelf without touching the original library', () => {
    const { library, shelfId } = libraryWithOneItem()
    const after = libraryReducer(library, { kind: 'deleteShelf', shelfId })
    expect(after.sections[0].shelves.some((shelf) => shelf.id === shelfId)).toBe(false)
    expect(library.sections[0].shelves[0].id).toBe(shelfId)
  })

  it('adds items to a shelf inside an artist', () => {
    const { library, artistId } = libraryWithArtist()
    const artBooksId = findItem(library, artistId)?.profile?.shelves[0].id ?? ''
    const after = libraryReducer(library, {
      kind: 'addItem',
      shelfId: artBooksId,
      item: { title: 'The Art of Something', coverUrl: '', link: '' },
    })
    const artBooks = findItem(after, artistId)?.profile?.shelves[0]
    expect(artBooks?.name).toBe('Art books')
    expect(artBooks?.items.map((item) => item.title)).toEqual(['The Art of Something'])
  })

  it('adds and deletes artist links', () => {
    const { library, artistId } = libraryWithArtist()
    const withLink = libraryReducer(library, {
      kind: 'addProfileLink',
      itemId: artistId,
      url: ' https://artstation.com/someone ',
      label: '',
    })
    const link = findItem(withLink, artistId)?.profile?.links[0]
    expect(link?.url).toBe('https://artstation.com/someone')

    const without = libraryReducer(withLink, {
      kind: 'deleteProfileLink',
      itemId: artistId,
      linkId: link?.id ?? '',
    })
    expect(findItem(without, artistId)?.profile?.links).toEqual([])
  })
})

describe('moving and sorting', () => {
  function shelfWith(titles: string[]): Library {
    let library = createStarterLibrary()
    const shelfId = library.sections[0].shelves[0].id
    for (const title of titles) {
      library = libraryReducer(library, {
        kind: 'addItem',
        shelfId,
        item: { title, type: 'Anime', status: 'done', coverUrl: '', link: '' },
      })
    }
    return library
  }
  const titles = (library: Library) =>
    library.sections[0].shelves[0].items.map((item) => item.title)
  const idOf = (library: Library, title: string) =>
    library.sections[0].shelves[0].items.find((item) => item.title === title)?.id ?? ''

  it('moves an item before or after another', () => {
    const library = shelfWith(['A', 'B', 'C'])
    const toFront = libraryReducer(library, {
      kind: 'moveItem',
      itemId: idOf(library, 'C'),
      targetId: idOf(library, 'A'),
      position: 'before',
    })
    expect(titles(toFront)).toEqual(['C', 'A', 'B'])
    const toEnd = libraryReducer(library, {
      kind: 'moveItem',
      itemId: idOf(library, 'A'),
      targetId: idOf(library, 'C'),
      position: 'after',
    })
    expect(titles(toEnd)).toEqual(['B', 'C', 'A'])
  })

  it('gives undated items dates that keep their order', () => {
    const library = shelfWith(['A', 'B'])
    const undated: Library = {
      ...library,
      sections: library.sections.map((section) => ({
        ...section,
        shelves: section.shelves.map((shelf) => ({
          ...shelf,
          items: shelf.items.map((item) => ({ ...item, addedAt: undefined })),
        })),
      })),
    }
    const stamped = stampMissingDates(undated, 1000)
    expect(stamped.sections[0].shelves[0].items.map((item) => item.addedAt)).toEqual([1000, 1001])
  })

  it('sorts by rating, ignoring ratings on unfinished items, keeping ties in order', () => {
    let library = shelfWith(['A', 'B', 'C', 'D'])
    const rate = (title: string, rating: number) => {
      library = libraryReducer(library, { kind: 'setItemRating', itemId: idOf(library, title), rating })
    }
    rate('B', 3.5)
    rate('C', 5)
    rate('D', 4.5)
    library = libraryReducer(library, {
      kind: 'setItemStatus',
      itemId: idOf(library, 'D'),
      status: 'planned',
    })
    const shelf = { ...library.sections[0].shelves[0], sort: 'rating' as const }
    expect(visibleItems(shelf).map((item) => item.title)).toEqual(['C', 'B', 'A', 'D'])
  })

  it('puts favourites first in their own order, with the rest following in theirs', () => {
    let library = shelfWith(['A', 'B', 'C', 'D', 'E'])
    for (const title of ['D', 'B']) {
      library = libraryReducer(library, { kind: 'toggleFavourite', itemId: idOf(library, title) })
    }
    const shelf = { ...library.sections[0].shelves[0], sort: 'favourites' as const }
    expect(visibleItems(shelf).map((item) => item.title)).toEqual(['B', 'D', 'A', 'C', 'E'])
  })

  it('treats the removed "Newest first" sort as custom', () => {
    const library = shelfWith(['B', 'A'])
    const shelf = { ...library.sections[0].shelves[0], sort: 'newest' } as unknown as Shelf
    expect(visibleItems(shelf).map((item) => item.title)).toEqual(['B', 'A'])
  })
})

describe('isWebUrl', () => {
  it('accepts web addresses and rejects everything else', () => {
    expect(isWebUrl('https://www.artstation.com/someone')).toBe(true)
    expect(isWebUrl('frieren.jpg')).toBe(false)
    expect(isWebUrl('javascript:alert(1)')).toBe(false)
  })
})

describe('platformName', () => {
  it('recognizes common art platforms and falls back to the site name', () => {
    expect(platformName('https://x.com/someone')).toBe('X (Twitter)')
    expect(platformName('https://www.instagram.com/someone')).toBe('Instagram')
    expect(platformName('https://someone.artstation.com')).toBe('ArtStation')
    expect(platformName('https://www.3dtotal.com/shop')).toBe('3dtotal.com')
  })
})

describe('notes', () => {
  it('saves a note and when it was last edited, without touching anything else', () => {
    const starter = createStarterLibrary()
    const shelfId = starter.sections[0].shelves[0].id
    const library = libraryReducer(starter, {
      kind: 'addItem',
      shelfId,
      item: { title: 'Frieren', type: 'Anime', status: 'done', coverUrl: '', link: '', rating: 5 },
    })
    const itemId = library.sections[0].shelves[0].items[0].id
    const noted = libraryReducer(library, {
      kind: 'setItemNote',
      itemId,
      note: 'Fern is my favourite',
      editedAt: 1234,
    })
    const item = findItem(noted, itemId)
    expect(item?.note).toBe('Fern is my favourite')
    expect(item?.noteEditedAt).toBe(1234)
    expect(item?.rating).toBe(5)
  })
})


describe('references', () => {
  /** A library with References › Anatomy › Hands and High fantasy, made with the reducer. */
  function libraryWithFolders() {
    let library = createStarterLibrary()
    const folderNamed = (name: string) => {
      const folder = library.references.folders.find((candidate) => candidate.name === name)
      if (folder === undefined) throw new Error(`No folder ${name}`)
      return folder
    }
    library = libraryReducer(library, {
      kind: 'addReferenceFolder',
      parentId: ROOT_FOLDER_ID,
      name: 'Anatomy',
    })
    library = libraryReducer(library, {
      kind: 'addReferenceFolder',
      parentId: folderNamed('Anatomy').id,
      name: 'Hands',
    })
    library = libraryReducer(library, {
      kind: 'addReferenceFolder',
      parentId: ROOT_FOLDER_ID,
      name: 'High fantasy',
    })
    return { library, folderNamed }
  }

  it('starts with an empty References area and a References shelf in Art', () => {
    const library = createStarterLibrary()
    expect(library.references).toEqual({ folders: [], images: [] })
    const art = library.sections.find((section) => section.name === 'Art')
    expect(art?.shelves.map((shelf) => shelf.kind)).toContain('references')
  })

  it('keeps one image in several folders, and removing it from one leaves the other', () => {
    const { library: start, folderNamed } = libraryWithFolders()
    const hands = folderNamed('Hands').id
    const fantasy = folderNamed('High fantasy').id
    let library = libraryReducer(start, {
      kind: 'addReferenceImages',
      folderId: hands,
      images: [{ id: 'img1', name: 'hand.png', addedAt: 1 }],
    })
    library = libraryReducer(library, {
      kind: 'addImagesToFolder',
      imageIds: ['img1'],
      folderId: fantasy,
    })
    expect(library.references.images).toHaveLength(1)
    expect(library.references.images[0].folderIds).toEqual([hands, fantasy])

    library = libraryReducer(library, {
      kind: 'removeImagesFromFolder',
      imageIds: ['img1'],
      folderId: hands,
    })
    expect(library.references.images[0].folderIds).toEqual([fantasy])
  })

  it('deletes a folder with the folders inside it, keeping images that live elsewhere', () => {
    const { library: start, folderNamed } = libraryWithFolders()
    const hands = folderNamed('Hands').id
    const fantasy = folderNamed('High fantasy').id
    let library = libraryReducer(start, {
      kind: 'addReferenceImages',
      folderId: hands,
      images: [
        { id: 'only-hands', name: 'a.png', addedAt: 1 },
        { id: 'also-fantasy', name: 'b.png', addedAt: 2 },
      ],
    })
    library = libraryReducer(library, {
      kind: 'addImagesToFolder',
      imageIds: ['also-fantasy'],
      folderId: fantasy,
    })

    library = libraryReducer(library, {
      kind: 'deleteReferenceFolder',
      folderId: folderNamed('Anatomy').id,
    })
    expect(library.references.folders.map((folder) => folder.name)).toEqual(['High fantasy'])
    expect(library.references.images.map((image) => image.id)).toEqual(['also-fantasy'])
    expect(library.references.images[0].folderIds).toEqual([fantasy])
  })

  it('moves images from one folder to another, keeping their other folders', () => {
    const { library: start, folderNamed } = libraryWithFolders()
    const hands = folderNamed('Hands').id
    const fantasy = folderNamed('High fantasy').id
    let library = libraryReducer(start, {
      kind: 'addReferenceImages',
      folderId: ROOT_FOLDER_ID,
      images: [
        { id: 'a', name: 'a.png', addedAt: 1 },
        { id: 'b', name: 'b.png', addedAt: 2 },
      ],
    })
    library = libraryReducer(library, {
      kind: 'addImagesToFolder',
      imageIds: ['b'],
      folderId: fantasy,
    })

    library = libraryReducer(library, {
      kind: 'moveReferenceImages',
      imageIds: ['a', 'b'],
      fromFolderId: ROOT_FOLDER_ID,
      toFolderId: hands,
    })
    const folders = Object.fromEntries(
      library.references.images.map((image) => [image.id, image.folderIds]),
    )
    expect(folders).toEqual({ a: [hands], b: [fantasy, hands] })
  })

  it('deletes several images at once', () => {
    let library = libraryReducer(createStarterLibrary(), {
      kind: 'addReferenceImages',
      folderId: ROOT_FOLDER_ID,
      images: [
        { id: 'a', name: 'a.png', addedAt: 1 },
        { id: 'b', name: 'b.png', addedAt: 2 },
        { id: 'c', name: 'c.png', addedAt: 3 },
      ],
    })
    library = libraryReducer(library, { kind: 'deleteReferenceImages', imageIds: ['a', 'c'] })
    expect(library.references.images.map((image) => image.id)).toEqual(['b'])
  })

  it('tags an image once, reusing the spelling of a tag used before', () => {
    let library = libraryReducer(createStarterLibrary(), {
      kind: 'addReferenceImages',
      folderId: ROOT_FOLDER_ID,
      images: [
        { id: 'a', name: 'a.png', addedAt: 1 },
        { id: 'b', name: 'b.png', addedAt: 2 },
      ],
    })
    library = libraryReducer(library, { kind: 'addReferenceTag', imageId: 'a', tag: 'hands' })
    library = libraryReducer(library, { kind: 'addReferenceTag', imageId: 'b', tag: ' Hands ' })
    library = libraryReducer(library, { kind: 'addReferenceTag', imageId: 'b', tag: 'HANDS' })
    expect(library.references.images.map((image) => image.tags)).toEqual([['hands'], ['hands']])

    library = libraryReducer(library, { kind: 'removeReferenceTag', imageId: 'b', tag: 'hands' })
    expect(library.references.images[1].tags).toEqual([])
  })

  it('finds images with every chosen tag, and counts how often each tag is used', () => {
    let library = libraryReducer(createStarterLibrary(), {
      kind: 'addReferenceImages',
      folderId: ROOT_FOLDER_ID,
      images: [
        { id: 'a', name: 'a.png', addedAt: 1 },
        { id: 'b', name: 'b.png', addedAt: 2 },
      ],
    })
    for (const [imageId, tag] of [
      ['a', 'hands'],
      ['a', 'lighting'],
      ['b', 'hands'],
    ]) {
      library = libraryReducer(library, { kind: 'addReferenceTag', imageId, tag })
    }
    const ids = (tags: string[]) =>
      imagesWithTags(library.references, tags).map((image) => image.id)
    expect(ids(['hands'])).toEqual(['a', 'b'])
    expect(ids(['hands', 'lighting'])).toEqual(['a'])
    expect(tagCounts(library.references)).toEqual([
      { tag: 'hands', count: 2 },
      { tag: 'lighting', count: 1 },
    ])
  })

  it('renames a reference image, ignoring an empty name', () => {
    let library = libraryReducer(createStarterLibrary(), {
      kind: 'addReferenceImages',
      folderId: ROOT_FOLDER_ID,
      images: [{ id: 'a', name: 'IMG_4521.png', addedAt: 1 }],
    })
    library = libraryReducer(library, {
      kind: 'renameReferenceImage',
      imageId: 'a',
      name: '  Elf archer outfit ',
    })
    expect(library.references.images[0].name).toBe('Elf archer outfit')
    library = libraryReducer(library, { kind: 'renameReferenceImage', imageId: 'a', name: '  ' })
    expect(library.references.images[0].name).toBe('Elf archer outfit')
  })
})

describe('usedImageIds', () => {
  it('lists every stored picture in use: references and cover pictures, artist pages too', () => {
    let library = createStarterLibrary()
    const animation = library.sections[0].shelves[0].id
    library = libraryReducer(library, {
      kind: 'addItem',
      shelfId: animation,
      item: { title: 'Arcane', coverUrl: '', link: '', coverImageId: 'cover1' },
    })
    library = libraryReducer(library, {
      kind: 'addReferenceImages',
      folderId: ROOT_FOLDER_ID,
      images: [{ id: 'ref1', name: 'a.png', addedAt: 1 }],
    })
    const artists = library.sections.find((section) => section.name === 'Art')?.shelves[0]
    library = libraryReducer(library, {
      kind: 'addItem',
      shelfId: artists?.id ?? '',
      item: {
        title: 'Wlop',
        coverUrl: '',
        link: '',
        coverImageId: 'cover2',
        profile: createArtistProfile(),
      },
    })
    const profileShelf = library.sections.find((section) => section.name === 'Art')?.shelves[0]
      .items[0].profile?.shelves[0]
    library = libraryReducer(library, {
      kind: 'addItem',
      shelfId: profileShelf?.id ?? '',
      item: { title: 'Ghostblade', coverUrl: '', link: '', coverImageId: 'cover3' },
    })
    expect([...usedImageIds(library)].sort()).toEqual(['cover1', 'cover2', 'cover3', 'ref1'])
  })
})

describe('adding a shelf', () => {
  it('makes the kind of shelf chosen, even an items shelf in the artists section', () => {
    let library = createStarterLibrary()
    const art = library.sections.find((section) => section.name === 'Art')
    library = libraryReducer(library, {
      kind: 'addShelf',
      sectionId: art?.id ?? '',
      name: 'Courses',
      holds: 'media',
    })
    library = libraryReducer(library, {
      kind: 'addShelf',
      sectionId: art?.id ?? '',
      name: 'Brushes',
      holds: 'links',
    })
    const shelves = library.sections.find((section) => section.name === 'Art')?.shelves ?? []
    const kinds = shelves.slice(-2).map((shelf) => [shelf.name, shelf.kind])
    expect(kinds).toEqual([
      ['Courses', 'media'],
      ['Brushes', 'links'],
    ])
  })
})

describe('findSameTitle', () => {
  function libraryWithFrieren() {
    let library = createStarterLibrary()
    library = libraryReducer(library, {
      kind: 'addItem',
      shelfId: library.sections[0].shelves[0].id,
      item: { title: "Frieren: Beyond Journey's End", coverUrl: '', link: '' },
    })
    const artists = library.sections.find((section) => section.name === 'Art')?.shelves[0]
    library = libraryReducer(library, {
      kind: 'addItem',
      shelfId: artists?.id ?? '',
      item: { title: 'Wlop', coverUrl: '', link: '', profile: createArtistProfile() },
    })
    const artBooks = library.sections.find((section) => section.name === 'Art')?.shelves[0]
      .items[0].profile?.shelves[0]
    library = libraryReducer(library, {
      kind: 'addItem',
      shelfId: artBooks?.id ?? '',
      item: { title: 'Ghostblade', coverUrl: '', link: '' },
    })
    return library
  }

  it('finds the same title anywhere, ignoring capitals, accents, and punctuation', () => {
    const library = libraryWithFrieren()
    const found = findSameTitle(library, '  frieren BEYOND journeys end ')
    expect([found?.item.title, found?.where]).toEqual([
      "Frieren: Beyond Journey's End",
      'Watch › Animation',
    ])
    expect(findSameTitle(library, 'ghóstblade')?.where).toBe('Art › Artists › Wlop › Art books')
  })

  it('only counts the whole title, and nothing for an empty one', () => {
    const library = libraryWithFrieren()
    expect(findSameTitle(library, 'Frieren')).toBeUndefined()
    expect(findSameTitle(library, '   ')).toBeUndefined()
  })
})
