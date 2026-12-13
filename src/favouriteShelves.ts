// Gathers every favourite in the library onto the shelves it lives on, for the
// Favourites page and the scroll of its shelves in the sidebar.

import {
  DEFAULT_STATUS_LABELS,
  shelfKind,
  shelfStatusLabels,
  visibleItems,
  type Library,
  type LibraryItem,
  type Shelf,
  type StatusLabels,
} from './library'

export interface FavouriteShelf {
  key: string
  name: string
  /** Where the shelf comes from, shown next to its name. */
  origin: string
  statusLabels: StatusLabels
  holdsArtists: boolean
  entries: { item: LibraryItem; byline?: string }[]
}

/** The shelf's favourites in its own sort order, ignoring its filter so none are hidden. */
function favouritesOn(shelf: Shelf): LibraryItem[] {
  return visibleItems({ ...shelf, filter: 'all' }).filter((item) => item.favourite)
}

/**
 * Collects favourites from every shelf. Shelves inside artists (like "Art
 * books") are combined by name across all artists, so all favourite art
 * books sit on one shelf.
 */
export function collectFavouriteShelves(library: Library): FavouriteShelf[] {
  const shelves: FavouriteShelf[] = []
  const insideArtists = new Map<string, FavouriteShelf>()

  for (const section of library.sections) {
    for (const shelf of section.shelves) {
      const items = favouritesOn(shelf)
      if (items.length > 0) {
        shelves.push({
          key: shelf.id,
          name: shelf.name,
          origin: section.name,
          statusLabels: shelfStatusLabels(shelf, section),
          holdsArtists: shelfKind(shelf, section) === 'artists',
          entries: items.map((item) => ({ item })),
        })
      }
      for (const artist of visibleItems({ ...shelf, filter: 'all' })) {
        for (const innerShelf of artist.profile?.shelves ?? []) {
          const items = favouritesOn(innerShelf)
          if (items.length === 0) continue
          const key = innerShelf.name.toLowerCase()
          let group = insideArtists.get(key)
          if (group === undefined) {
            group = {
              key: `artists-${key}`,
              name: innerShelf.name,
              origin: 'From artist pages',
              statusLabels: DEFAULT_STATUS_LABELS,
              holdsArtists: false,
              entries: [],
            }
            insideArtists.set(key, group)
          }
          group.entries.push(...items.map((item) => ({ item, byline: `by ${artist.title}` })))
        }
      }
    }
  }
  return [...shelves, ...insideArtists.values()]
}

/** The page id of a Favourites shelf, so the sidebar scroll can jump to it. */
export function favouriteShelfAnchor(shelf: FavouriteShelf): string {
  return `favourites-${shelf.key.replace(/\s+/g, '-')}`
}
