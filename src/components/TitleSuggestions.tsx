import { useEffect, useState } from 'react'
import { shelfCoverUrl } from '../coverSizes'
import { SOURCE_NAMES, searchTitles, type SearchSource, type TitleMatch } from '../titleSearch'

/** Waits this long after the last keystroke before searching. */
const TYPING_PAUSE_MS = 350
/** Fewer letters than this aren't searched. */
export const MIN_QUERY_LENGTH = 2

type SearchState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; matches: TitleMatch[] }
  | { kind: 'failed' }

interface TitleSuggestionsProps {
  source: SearchSource
  query: string
  onPick: (match: TitleMatch) => void
}

/** Matching titles from a public database, shown under the title box while typing. */
export function TitleSuggestions({ source, query, onPick }: TitleSuggestionsProps) {
  const [state, setState] = useState<SearchState>({ kind: 'idle' })
  const trimmed = query.trim()
  const longEnough = trimmed.length >= MIN_QUERY_LENGTH

  useEffect(() => {
    if (!longEnough) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setState({ kind: 'loading' })
      searchTitles(source, trimmed, controller.signal)
        .then((matches) => setState({ kind: 'done', matches }))
        .catch(() => {
          // A newer search replaced this one; that isn't a failure.
          if (!controller.signal.aborted) setState({ kind: 'failed' })
        })
    }, TYPING_PAUSE_MS)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [source, trimmed, longEnough])

  if (!longEnough || state.kind === 'idle') return null

  return (
    <div className="title-suggestions" aria-live="polite">
      {state.kind === 'loading' && <p className="suggestion-note">Searching {SOURCE_NAMES[source]}…</p>}
      {state.kind === 'failed' && (
        <p className="suggestion-note">
          Couldn't search right now. You can still fill it in yourself.
        </p>
      )}
      {state.kind === 'done' && state.matches.length === 0 && (
        <p className="suggestion-note">No matches. Fill it in yourself below.</p>
      )}
      {state.kind === 'done' && state.matches.length > 0 && (
        <ul aria-label="Matching titles">
          {state.matches.map((match) => (
            <li key={match.id}>
              <button type="button" className="suggestion" onClick={() => onPick(match)}>
                <SuggestionCover url={match.coverUrl} />
                <span className="suggestion-text">
                  <span className="suggestion-title">{match.title}</span>
                  <span className="suggestion-meta">
                    {[match.type, match.year].filter(Boolean).join(' · ')}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** A match's cover, or a blank space if it has none or it fails to load. */
function SuggestionCover({ url }: { url: string }) {
  const [failed, setFailed] = useState(false)
  return url !== '' && !failed ? (
    <img src={shelfCoverUrl(url)} alt="" onError={() => setFailed(true)} />
  ) : (
    <span className="suggestion-no-cover" aria-hidden="true" />
  )
}
