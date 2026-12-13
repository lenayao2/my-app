import { describe, expect, it } from 'vitest'
import { backupFileName, countItems, createBackupFile, readBackupFile } from './backup'
import { createStarterLibrary, libraryReducer, type Library } from './library'

function libraryWithNote(): Library {
  const starter = createStarterLibrary()
  const shelfId = starter.sections[0].shelves[0].id
  return libraryReducer(starter, {
    kind: 'addItem',
    shelfId,
    item: {
      title: 'Goodbye Lara',
      type: 'Anime',
      status: 'done',
      coverUrl: '',
      link: '',
      rating: 4.5,
      note: 'Rewatch the festival episode',
    },
  })
}

describe('backups', () => {
  it('saves the whole library, notes included, and reads it back the same', () => {
    const library = libraryWithNote()
    const result = readBackupFile(createBackupFile(library))
    expect('library' in result && result.library).toEqual(library)
  })

  it('carries reference images along with the library', () => {
    const library = libraryWithNote()
    const images = { img1: 'data:image/png;base64,cGl4ZWxz' }
    const result = readBackupFile(createBackupFile(library, images))
    expect('images' in result && result.images).toEqual(images)
  })

  it('reads older backups, which have no images, as having none', () => {
    const result = readBackupFile(createBackupFile(libraryWithNote()))
    expect('images' in result && result.images).toEqual({})
  })

  it('rejects a file that is not a library backup', () => {
    expect(readBackupFile('not json at all')).toHaveProperty('error')
    expect(readBackupFile(JSON.stringify({ hello: 'world' }))).toHaveProperty('error')
  })

  it('upgrades a library saved in an older format', () => {
    const olderLibrary = {
      version: 3,
      sections: [
        {
          id: 'art',
          name: 'Art',
          kind: 'artists',
          statusLabels: { done: 'Done', planned: 'Planned' },
          shelves: [{ id: 'artists', name: 'Artists', types: [], items: [] }],
        },
      ],
    }
    const result = readBackupFile(JSON.stringify(olderLibrary))
    expect('library' in result && result.library.version).toBe(6)
    expect(
      'library' in result && result.library.sections[0].shelves.map((shelf) => shelf.name),
    ).toEqual(['Artists', 'Art books', 'Tutorials', 'Websites', 'References'])
  })

  it('counts every item, including ones inside artist pages', () => {
    expect(countItems(libraryWithNote())).toBe(1)
  })

  it('names the file after the day it was made', () => {
    expect(backupFileName(new Date(2026, 10, 20))).toBe('my-library-backup-2026-11-20.json')
  })
})
