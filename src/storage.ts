// Saves the library in the browser's localStorage so it survives a refresh.

import {
  LIBRARY_VERSION,
  GAME_GENRES,
  createArtResourceShelves,
  createReferencesShelf,
  createShelf,
  createStarterLibrary,
  renameLightNovels,
  stampMissingDates,
  type ItemStatus,
  type Library,
  type LibraryItem,
  type Section,
  type Shelf,
} from './library'

export const STORAGE_KEY = 'art-library'
const BACKUP_KEY = 'art-library-unreadable-backup'

export interface LoadResult {
  library: Library
  /** Set when saved data existed but could not be read. */
  error?: string
}

/** The first saved format (October 13, 2026): every item had a type and status. */
interface Version1Library {
  sections: {
    shelves: {
      items: {
        id: string
        title: string
        type: string
        status: ItemStatus
        coverUrl: string
        link: string
      }[]
    }[]
  }[]
}

function isCurrentLibrary(value: unknown): value is Library {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Library).version === LIBRARY_VERSION &&
    Array.isArray((value as Library).sections)
  )
}

/** The fifth saved format (November 22 to 27, 2026): Forever and Play-once game shelves. */
type Version5Library = Omit<Library, 'version'> & { version: 5 }

function isVersion5Library(value: unknown): value is Version5Library {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Version5Library).version === 5 &&
    Array.isArray((value as Version5Library).sections)
  )
}

/** Old game types that become genres; "Game" only switched on title search, which genres now do. */
const OLD_GAME_TYPES: Record<string, string | null> = {
  'Story game': 'Story / Visual novel',
  'Visual novel': 'Story / Visual novel',
  Game: null,
}

/** Gives a games shelf the genres (keeping any it had), letting each game have several. */
function asGameShelf(shelf: Shelf, name = shelf.name): Shelf {
  const kept = shelf.types.filter((type) => !(type in OLD_GAME_TYPES))
  return {
    ...shelf,
    name,
    types: [...GAME_GENRES, ...kept.filter((type) => !GAME_GENRES.includes(type))],
    multipleTypes: true,
    items: shelf.items.map(({ type, ...item }) => {
      const genre = type === undefined ? null : type in OLD_GAME_TYPES ? OLD_GAME_TYPES[type] : type
      return { ...item, types: genre === null ? [] : [genre] }
    }),
  }
}

/**
 * Folds the "Play-once games" and "Forever games" shelves into one "AAA
 * games" shelf, keeping every game, and gives it and "Indie games" the
 * game genres as types. Sections without those shelves are left alone.
 */
function regroupGames(section: Section): Section {
  const named = (name: string) => section.shelves.find((shelf) => shelf.name === name)
  const playOnce = named('Play-once games')
  const forever = named('Forever games')
  const first = playOnce ?? forever
  if (first === undefined) return section
  const aaa = asGameShelf(
    { ...first, items: [...(playOnce?.items ?? []), ...(forever?.items ?? [])] },
    'AAA games',
  )
  return {
    ...section,
    shelves: section.shelves
      .filter((shelf) => shelf !== forever || shelf === first)
      .map((shelf) =>
        shelf === first ? aaa : shelf.name === 'Indie games' ? asGameShelf(shelf) : shelf,
      ),
  }
}

/** Regroups the game shelves into AAA games and Indie games, with genres as types. */
export function migrateFromVersion5(old: Version5Library): Library {
  return { ...old, version: LIBRARY_VERSION, sections: old.sections.map(regroupGames) }
}

/** The fourth saved format (October 14 to November 22, 2026): no References yet. */
type Version4Library = Omit<Library, 'version' | 'references'> & { version: 4 }

function isVersion4Library(value: unknown): value is Version4Library {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Version4Library).version === 4 &&
    Array.isArray((value as Version4Library).sections)
  )
}

/** The second saved format (October 14, 2026): same shape, "Want to …" labels. */
type Version2Library = Omit<Library, 'version' | 'references'> & { version: 2 }

function isVersion2Library(value: unknown): value is Version2Library {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Version2Library).version === 2 &&
    Array.isArray((value as Version2Library).sections)
  )
}

/** The third saved format (October 14, 2026): an artists section held only artists. */
type Version3Library = Omit<Library, 'version' | 'references'> & { version: 3 }

function isVersion3Library(value: unknown): value is Version3Library {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as Version3Library).version === 3 &&
    Array.isArray((value as Version3Library).sections)
  )
}

/** Adds the References shelf to the Art section, and an empty References area. */
export function migrateFromVersion4(old: Version4Library): Version5Library {
  return {
    ...old,
    version: 5,
    sections: old.sections.map((section) =>
      section.kind === 'artists'
        ? { ...section, shelves: [...section.shelves, createReferencesShelf()] }
        : section,
    ),
    references: { folders: [], images: [] },
  }
}

/** Adds the Art books, Tutorials, and Websites shelves under the artists. */
export function migrateFromVersion3(old: Version3Library): Version4Library {
  return {
    ...old,
    version: 4,
    sections: old.sections.map((section) =>
      section.kind === 'artists'
        ? {
            ...section,
            shelves: [
              ...section.shelves.map((shelf) => ({ ...shelf, kind: 'artists' as const })),
              ...createArtResourceShelves(),
            ],
          }
        : section,
    ),
  }
}

/** Shortens "Want to watch" to "To watch" (and read, play) so the badges fit. */
export function migrateFromVersion2(old: Version2Library): Version3Library {
  return {
    ...old,
    version: 3,
    sections: old.sections.map((section) => ({
      ...section,
      statusLabels: {
        ...section.statusLabels,
        planned: section.statusLabels.planned.replace(/^Want to /, 'To '),
      },
    })),
  }
}

function isVersion1Library(value: unknown): value is Version1Library {
  return (
    typeof value === 'object' &&
    value !== null &&
    !('version' in value) &&
    Array.isArray((value as Version1Library).sections)
  )
}

/** Moves each old item onto the new shelf that accepts its type. */
export function migrateFromVersion1(old: Version1Library): Library {
  const library = createStarterLibrary()
  const leftovers: LibraryItem[] = []
  const oldItems = old.sections.flatMap((section) =>
    section.shelves.flatMap((shelf) => shelf.items),
  )
  for (const item of oldItems) {
    const shelf = library.sections
      .flatMap((section) => section.shelves)
      .find((candidate) => candidate.types.includes(item.type))
    if (shelf) {
      shelf.items.push(item)
    } else {
      leftovers.push(item)
    }
  }
  if (leftovers.length > 0) {
    library.sections[0].shelves.push({
      ...createShelf('Moved from the old version'),
      items: leftovers,
    })
  }
  return library
}

/**
 * Turns a parsed saved library, in any format the app has ever used, into
 * the current format. Returns undefined if it isn't a library at all.
 */
export function upgradeToCurrent(parsed: unknown): Library | undefined {
  let current: Library | undefined
  if (isCurrentLibrary(parsed)) {
    current = parsed
  } else if (isVersion5Library(parsed)) {
    current = migrateFromVersion5(parsed)
  } else if (isVersion4Library(parsed)) {
    current = migrateFromVersion5(migrateFromVersion4(parsed))
  } else if (isVersion3Library(parsed)) {
    current = migrateFromVersion5(migrateFromVersion4(migrateFromVersion3(parsed)))
  } else if (isVersion2Library(parsed)) {
    current = migrateFromVersion5(
      migrateFromVersion4(migrateFromVersion3(migrateFromVersion2(parsed))),
    )
  } else if (isVersion1Library(parsed)) {
    current = migrateFromVersion1(parsed)
  }
  return current && renameLightNovels(stampMissingDates(current, Date.now()))
}

export function loadLibrary(): LoadResult {
  let saved: string | null
  try {
    saved = localStorage.getItem(STORAGE_KEY)
  } catch {
    return {
      library: createStarterLibrary(),
      error: 'This browser is blocking saved data, so changes will not be kept after a refresh.',
    }
  }
  if (saved === null) {
    return { library: createStarterLibrary() }
  }
  try {
    const library = upgradeToCurrent(JSON.parse(saved))
    if (library) {
      // Saves any upgrade or new dates right away, so they don't change on every refresh.
      if (JSON.stringify(library) !== saved) saveLibrary(library)
      return { library }
    }
  } catch {
    // Falls through to the backup below.
  }
  try {
    localStorage.setItem(BACKUP_KEY, saved)
  } catch {
    // Nothing more can be done if storage is failing.
  }
  return {
    library: createStarterLibrary(),
    error: 'Your saved library could not be read, so a fresh one was started. The old data was kept as a backup.',
  }
}

/** Returns false if the library could not be saved. */
export function saveLibrary(library: Library): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(library))
    return true
  } catch {
    return false
  }
}
