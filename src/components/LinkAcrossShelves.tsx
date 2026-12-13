import { useState } from 'react'
import { titleWords, type LinkChoice } from '../library'

/** The most matches listed at once; typing more narrows them. */
const MOST_MATCHES = 8

interface LinkAcrossShelvesProps {
  choices: LinkChoice[]
  onLink: (targetId: string) => void
}

/**
 * Finds a series or item on another shelf by typing part of its title, to
 * link with: the anime with its manga, a book with its movie, a show with its game.
 */
export function LinkAcrossShelves({ choices, onLink }: LinkAcrossShelvesProps) {
  const [query, setQuery] = useState('')
  const words = titleWords(query)
  const matches =
    words.length < 2 ? [] : choices.filter((choice) => titleWords(choice.title).includes(words)).slice(0, MOST_MATCHES)

  return (
    <div className="link-across-shelves">
      <input
        type="search"
        className="link-across-search"
        aria-label="Link with another shelf"
        placeholder="Link with another shelf…"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      {words.length >= 2 && (
        <ul className="link-across-matches">
          {matches.length === 0 && <li className="link-across-none">Nothing on other shelves matches.</li>}
          {matches.map((choice) => (
            <li key={choice.targetId}>
              <button
                type="button"
                onClick={() => {
                  onLink(choice.targetId)
                  setQuery('')
                }}
              >
                <span className="link-across-title">{choice.title}</span>
                <span className="link-across-where">{choice.where}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
