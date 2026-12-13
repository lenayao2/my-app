import { memo } from 'react'
import { shownRating, type LibraryItem, type StatusLabels } from '../library'
import { CardCover } from './CardCover'
import { FavouriteButton } from './FavouriteButton'
import { StarDisplay } from './StarRating'

interface ItemCardProps {
  item: LibraryItem
  statusLabels: StatusLabels
  /** Opens the item: an artist's page, or the detail pop-up for anything else. */
  onOpen: () => void
  /** Missing in the Favourites tab, where items can't be deleted. */
  onDelete?: () => void
  onToggleFavourite: () => void
  /** Extra line under the title, like the artist an art book is from. */
  byline?: string
}

/**
 * One "book" on a shelf: its cover, then at most two lines underneath — the
 * title with its heart, and either its stars or a "To watch" tag. Type and
 * status live in the pop-up.
 */
function ItemCardBody({
  item,
  statusLabels,
  onOpen,
  onDelete,
  onToggleFavourite,
  byline,
}: ItemCardProps) {
  const isArtist = item.profile !== undefined
  const rating = shownRating(item)

  return (
    <div className={isArtist ? 'item-card item-card-artist' : 'item-card'}>
      <button
        type="button"
        className="cover-button"
        aria-label={`Open ${item.title}`}
        onClick={onOpen}
      >
        <CardCover item={item} className={isArtist ? 'cover cover-artist' : 'cover'} />
      </button>
      {isArtist && <FavouriteButton item={item} onToggle={onToggleFavourite} />}
      {onDelete && (
        <button
          type="button"
          className="icon-button delete-item"
          aria-label={`Delete ${item.title}`}
          title="Delete"
          onClick={onDelete}
        >
          ×
        </button>
      )}
      <div className="item-title-row">
        <p className="item-title">{item.title}</p>
      </div>
      {byline && <p className="item-subtitle">{byline}</p>}
      {item.profile && (
        <p className="item-subtitle">
          {item.profile.links.length} {item.profile.links.length === 1 ? 'link' : 'links'}
        </p>
      )}
      {!isArtist ? (
        // The heart shares the stars / "To watch" line, so the title gets the card's full width.
        <div className="item-meta-row">
          {item.status === 'planned' && (
            <span className="planned-tag">{statusLabels.planned}</span>
          )}
          {rating !== undefined && <StarDisplay rating={rating} />}
          <FavouriteButton item={item} onToggle={onToggleFavourite} variant="inline" />
        </div>
      ) : (
        <>
          {item.status === 'planned' && (
            <span className="planned-tag">{statusLabels.planned}</span>
          )}
          {rating !== undefined && <StarDisplay rating={rating} />}
        </>
      )}
    </div>
  )
}

/**
 * True if two sets of card props would draw the same card. Functions are new
 * on every draw but always act on the same item (by its id), so they're
 * skipped; an item that changed is a new object, so its card redraws.
 */
function sameCard(previous: ItemCardProps, next: ItemCardProps): boolean {
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]) as Set<keyof ItemCardProps>
  return [...keys].every(
    (key) => typeof next[key] === 'function' || previous[key] === next[key],
  )
}

/** A card on a shelf. Favouriting one show redraws only its card, not all of them. */
export const ItemCard = memo(ItemCardBody, sameCard)
