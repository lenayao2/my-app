import { useState } from 'react'
import type { Library } from '../library'
import { searchLibrary, type SearchResult } from '../search'
import { shelfCoverUrl } from '../coverSizes'
import { useCoverUrl, useImageUrl } from '../useImageUrl'
import { useBackdropClose } from '../useBackdropClose'

interface SearchDialogProps {
  library: Library
  onPick: (result: SearchResult) => void
  onClose: () => void
}

const GROUPS: { name: string; kinds: SearchResult['kind'][] }[] = [
  { name: 'Items', kinds: ['item'] },
  { name: 'Artists and their pages', kinds: ['artist', 'artistItem'] },
  { name: 'References', kinds: ['reference'] },
]

/**
 * A pop-up for finding anything in the library by typing part of its name.
 * Arrow keys move through the results and Enter opens the chosen one.
 */
export function SearchDialog({ library, onPick, onClose }: SearchDialogProps) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const results = searchLibrary(library, query)
  // Shown grouped, so the order on screen is the order the arrow keys follow.
  const ordered = GROUPS.flatMap((group) =>
    results.filter((result) => group.kinds.includes(result.kind)),
  )
  const chosen = Math.min(active, ordered.length - 1)

  const backdropClose = useBackdropClose(onClose)

  return (
    <div className="dialog-backdrop search-backdrop" {...backdropClose}>
      <div
        className="dialog search-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Search your library"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Escape') onClose()
          else if (event.key === 'ArrowDown') {
            event.preventDefault()
            setActive(Math.min(chosen + 1, ordered.length - 1))
          } else if (event.key === 'ArrowUp') {
            event.preventDefault()
            setActive(Math.max(chosen - 1, 0))
          } else if (event.key === 'Enter' && ordered[chosen]) {
            event.preventDefault()
            onPick(ordered[chosen])
          }
        }}
      >
        <input
          className="search-input"
          aria-label="Search your library"
          placeholder="Search titles, tags, notes, and sources…"
          value={query}
          autoFocus
          onChange={(event) => {
            setQuery(event.target.value)
            setActive(0)
          }}
        />
        {query.trim() !== '' && ordered.length === 0 && (
          <p className="search-empty">Nothing matches “{query.trim()}”.</p>
        )}
        {GROUPS.map((group) => {
          const inGroup = ordered.filter((result) => group.kinds.includes(result.kind))
          if (inGroup.length === 0) return null
          return (
            <section key={group.name} className="search-group" aria-label={group.name}>
              <h3>{group.name}</h3>
              <ul>
                {inGroup.map((result) => {
                  const index = ordered.indexOf(result)
                  const id = 'item' in result ? result.item.id : result.image.id
                  return (
                    <li key={`${result.kind}-${id}`}>
                      <button
                        type="button"
                        className={index === chosen ? 'search-result active' : 'search-result'}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => onPick(result)}
                      >
                        <ResultPicture result={result} />
                        <span className="search-result-text">
                          <span className="search-result-title">{result.title}</span>
                          <span className="search-result-where">{result.where}</span>
                          {result.because && (
                            <span className="search-result-why">{result.because}</span>
                          )}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
        <p className="search-hint">↑ ↓ to choose · Enter to open · Esc to close</p>
      </div>
    </div>
  )
}

/** A small cover, artist picture, or reference image beside each result. */
function ResultPicture({ result }: { result: SearchResult }) {
  if (result.kind === 'reference') return <ReferencePicture imageId={result.image.id} />
  return <ItemPicture item={result.item} />
}

function ItemPicture({ item }: { item: { coverUrl: string; coverImageId?: string } }) {
  const cover = shelfCoverUrl(useCoverUrl(item))
  return cover ? (
    <img className="search-result-picture" src={cover} alt="" />
  ) : (
    <span className="search-result-picture search-result-blank" aria-hidden="true" />
  )
}

function ReferencePicture({ imageId }: { imageId: string }) {
  const url = useImageUrl(imageId)
  return url ? (
    <img className="search-result-picture" src={url} alt="" />
  ) : (
    <span className="search-result-picture search-result-blank" aria-hidden="true" />
  )
}
