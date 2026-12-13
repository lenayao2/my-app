import { collectFavouriteShelves, favouriteShelfAnchor } from '../favouriteShelves'
import type { Library, LibraryItem, StatusLabels } from '../library'
import { ItemCard } from './ItemCard'

interface FavouritesPageProps {
  library: Library
  onOpenItem: (item: LibraryItem, statusLabels: StatusLabels) => void
  onToggleFavourite: (item: LibraryItem) => void
}

/**
 * Every favourite in the library, on the shelves they live on. Nothing is
 * copied: this page looks through the library each time it's shown.
 */
export function FavouritesPage({
  library,
  onOpenItem,
  onToggleFavourite,
}: FavouritesPageProps) {
  const shelves = collectFavouriteShelves(library)

  return (
    <>
      <div className="section-header">
        <h2>♥ Favourites</h2>
      </div>
      {shelves.length === 0 && (
        <div className="empty-favourites">
          <p>No favourites yet.</p>
          <p>
            Hover over any cover and click its ♡, or use “Add to favourites” in its pop-up or artist
            page.
          </p>
        </div>
      )}
      {shelves.map((shelf) => (
        <section
          key={shelf.key}
          id={favouriteShelfAnchor(shelf)}
          className="shelf"
          aria-label={shelf.name}
        >
          <header className="shelf-header">
            <div className="editable-name">
              <h3>{shelf.name}</h3>
              <span className="shelf-origin">{shelf.origin}</span>
            </div>
          </header>
          <ul className={shelf.holdsArtists ? 'shelf-items holds-artists' : 'shelf-items'}>
            {shelf.entries.map(({ item, byline }) => (
              <li key={item.id} className="shelf-slot">
                <ItemCard
                  item={item}
                  statusLabels={shelf.statusLabels}
                  byline={byline}
                  onOpen={() => onOpenItem(item, shelf.statusLabels)}
                  onToggleFavourite={() => onToggleFavourite(item)}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}
