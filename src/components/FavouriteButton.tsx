import type { LibraryItem } from '../library'

interface FavouriteButtonProps {
  /** Only the title and favourite are needed, so the add form can use it before the item exists. */
  item: Pick<LibraryItem, 'title' | 'favourite'>
  onToggle: () => void
  /**
   * "corner" sits on an artist's round picture, "inline" next to a title,
   * and "labelled" shows text, for pop-ups and artist pages.
   */
  variant?: 'corner' | 'inline' | 'labelled'
}

/** A heart that adds an item to, or removes it from, the Favourites tab. */
export function FavouriteButton({ item, onToggle, variant = 'corner' }: FavouriteButtonProps) {
  const isFavourite = item.favourite === true
  const classes = ['favourite-button', `favourite-${variant}`]
  if (isFavourite) classes.push('is-favourite')
  return (
    <button
      type="button"
      className={classes.join(' ')}
      aria-pressed={isFavourite}
      aria-label={
        isFavourite ? `Remove ${item.title} from favourites` : `Add ${item.title} to favourites`
      }
      title={isFavourite ? 'Remove from favourites' : 'Add to favourites'}
      onClick={onToggle}
    >
      {isFavourite ? '♥' : '♡'}
      {variant === 'labelled' && <span>{isFavourite ? 'Favourite' : 'Add to favourites'}</span>}
    </button>
  )
}
