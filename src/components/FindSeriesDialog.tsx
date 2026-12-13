import { useEffect, useRef, useState } from 'react'
import { findSeriesOnShelf, type SeriesSuggestion, type StoryLink } from '../findSeries'
import { watchAniListWaits } from '../franchise'
import type { Shelf } from '../library'
import { useBackdropClose } from '../useBackdropClose'

interface FindSeriesDialogProps {
  shelf: Shelf
  /** The other shelves a story is looked for on. */
  otherShelves: Shelf[]
  onGroup: (groups: SeriesSuggestion[], links: StoryLink[]) => void
  /** Notes the AniList entries found while checking, so the next check skips looking them up. */
  onRemember: (aniListIds: Record<string, number>) => void
  onClose: () => void
}

type CheckState =
  | { kind: 'checking'; checked: number; total: number }
  | { kind: 'done'; groups: SeriesSuggestion[]; links: StoryLink[]; unchecked: string[] }

const groupKey = (group: SeriesSuggestion) => `group:${group.targetId}`
const linkKey = (link: StoryLink) => `link:${link.fromItemId}`

/**
 * Checks everything already on a shelf for items that belong together, and
 * for stories that continue on other shelves, and lists them unticked;
 * nothing changes until Lena ticks some and asks.
 */
export function FindSeriesDialog({ shelf, otherShelves, onGroup, onRemember, onClose }: FindSeriesDialogProps) {
  const [state, setState] = useState<CheckState>({ kind: 'checking', checked: 0, total: 0 })
  const [chosen, setChosen] = useState<string[]>([])
  const backdropClose = useBackdropClose(onClose)
  /** The shelves as they were when opened: grouping while checking doesn't restart the check. */
  const [shelvesAtOpen] = useState({ shelf, otherShelves })
  /** The latest way to remember entries, so the check needn't restart when it changes. */
  const remember = useRef(onRemember)
  useEffect(() => {
    remember.current = onRemember
  })
  /** AniList's questions for this minute are used up, so checking is paused. */
  const [waiting, setWaiting] = useState(false)
  useEffect(() => watchAniListWaits(setWaiting), [])

  // Closing stops the check.
  useEffect(() => {
    let cancelled = false
    findSeriesOnShelf(
      shelvesAtOpen.shelf,
      shelvesAtOpen.otherShelves,
      (checked, total) => !cancelled && setState({ kind: 'checking', checked, total }),
      () => cancelled,
    ).then(({ aniListIds, ...found }) => {
      if (Object.keys(aniListIds).length > 0) remember.current(aniListIds)
      if (!cancelled) setState({ kind: 'done', ...found })
    })
    return () => {
      cancelled = true
    }
  }, [shelvesAtOpen])

  const toggle = (key: string) =>
    setChosen((current) => (current.includes(key) ? current.filter((each) => each !== key) : [...current, key]))
  const tickBox = (key: string) => (
    <input type="checkbox" checked={chosen.includes(key)} onChange={() => toggle(key)} />
  )
  const found = state.kind === 'done' ? state.groups.length + state.links.length : 0

  return (
    <div className="dialog-backdrop" {...backdropClose}>
      <div
        className="dialog find-series-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={`Find series on “${shelf.name}”`}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
      >
        <h2>Find series on “{shelf.name}”</h2>
        {state.kind === 'checking' ? (
          <p className="find-series-status" role="status">
            {state.total === 0 ? 'Checking…' : `Checked ${state.checked} of ${state.total}…`}
            {waiting && ' Waiting for AniList, which allows only so many questions a minute…'}
          </p>
        ) : found === 0 ? (
          <p className="find-series-status" role="status">
            No series found
          </p>
        ) : (
          <>
            <p className="find-series-status" role="status">
              Found {found} possible series. Tick the ones to group.
            </p>
            {state.groups.length > 0 && (
              <ul className="find-series-list" aria-label="On this shelf">
                {state.groups.map((group) => (
                  <li key={group.targetId}>
                    <label>
                      {tickBox(groupKey(group))}
                      <span>
                        <strong>{group.name}</strong> ← {group.titles.join(', ')}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {state.links.length > 0 && (
              <>
                <h3 className="find-series-heading">Link with other shelves</h3>
                <ul className="find-series-list" aria-label="Link with other shelves">
                  {state.links.map((link) => (
                    <li key={link.fromItemId}>
                      <label>
                        {tickBox(linkKey(link))}
                        <span>
                          <strong>{link.fromName}</strong> ↔ {link.targetName} ({link.shelfName})
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}
        {state.kind === 'done' && state.unchecked.length > 0 && (
          <p className="find-series-unchecked" role="alert">
            Couldn't check {state.unchecked.length} {state.unchecked.length === 1 ? 'item' : 'items'} (
            {state.unchecked.join(', ')}): AniList was busy or unreachable. Try Find series again in a minute.
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="secondary-button" onClick={onClose}>
            Close
          </button>
          {state.kind === 'done' && found > 0 && (
            <button
              type="button"
              className="primary-button"
              disabled={chosen.length === 0}
              onClick={() =>
                onGroup(
                  state.groups.filter((group) => chosen.includes(groupKey(group))),
                  state.links.filter((link) => chosen.includes(linkKey(link))),
                )
              }
            >
              Group selected
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
