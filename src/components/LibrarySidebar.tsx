import { useState } from 'react'
import type { Library, Section, Shelf } from '../library'
import type { Background } from '../designs'
import { collectFavouriteShelves, favouriteShelfAnchor } from '../favouriteShelves'
import { AddNameForm } from './AddNameForm'
import { AddShelfForm, type ShelfHolds } from './AddShelfForm'
import { AmbienceToggle } from './AmbienceToggle'
import { AtmospherePicker } from './AtmospherePicker'

interface LibrarySidebarProps {
  library: Library
  showingFavourites: boolean
  currentSectionId: string | undefined
  currentShelfId: string | undefined
  onPickFavourites: () => void
  onPickSection: (section: Section) => void
  onPickShelf: (section: Section, shelfId: string) => void
  /** Opens the search pop-up. */
  onSearch: () => void
  onAddSection: (name: string) => void
  /** Adds a shelf to the section the circle is turned to. */
  onAddShelf: (section: Section, name: string, holds: ShelfHolds) => void
  onBackUp: () => void
  onRestore: (file: File) => void
  onOpenHistory: () => void
  background: Background
  onChangeBackground: (background: Background) => void
}

/**
 * The way around the library: a magic circle with the sections in fixed
 * places around a ring and Favourites (from every section) in the middle,
 * the chosen section's shelves on a scroll beneath it, then ways to add,
 * pick an atmosphere, and back up.
 */
export function LibrarySidebar({
  library,
  showingFavourites,
  currentSectionId,
  currentShelfId,
  onPickFavourites,
  onPickSection,
  onPickShelf,
  onSearch,
  onAddSection,
  onAddShelf,
  onBackUp,
  onRestore,
  onOpenHistory,
  background,
  onChangeBackground,
}: LibrarySidebarProps) {
  const sections = library.sections
  const active = sections.find((section) => section.id === currentSectionId) ?? sections[0]
  const step = 360 / Math.max(sections.length, 1)
  const [openForm, setOpenForm] = useState<'shelf' | 'section' | null>(null)

  /** Picks the first shelf of a section, or just the section if it has none. */
  const pickSection = (section: Section) => {
    const first = section.shelves[0]
    if (first) onPickShelf(section, first.id)
    else onPickSection(section)
  }

  return (
    <nav className="library-sidebar ornament-frame" aria-label="Library">
      <div className="circle-stage">
        <div className="circle-ring" aria-hidden="true">
          <svg viewBox="0 0 200 200">
            <g fill="none" stroke="currentColor">
              <circle cx="100" cy="100" r="96" strokeWidth="1.2" />
              <circle cx="100" cy="100" r="78" strokeWidth="0.6" strokeDasharray="2 4" />
              <circle cx="100" cy="100" r="40" strokeWidth="0.8" />
              <polygon
                strokeWidth="0.7"
                points={Array.from({ length: 7 }, (_, index) => {
                  const angle = (index * 3 * 2 * Math.PI) / 7 - Math.PI / 2
                  return `${100 + 74 * Math.cos(angle)},${100 + 74 * Math.sin(angle)}`
                }).join(' ')}
              />
            </g>
          </svg>
        </div>
        {sections.map((section, index) => {
          const angle = index * step
          return (
            <button
              key={section.id}
              type="button"
              className="circle-node"
              aria-current={
                !showingFavourites && section.id === currentSectionId ? 'true' : undefined
              }
              style={{
                transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-80px) rotate(${-angle}deg)`,
              }}
              onClick={() => pickSection(section)}
            >
              {section.name}
            </button>
          )
        })}
        <button
          type="button"
          className="circle-node circle-center"
          aria-current={showingFavourites ? 'page' : undefined}
          onClick={onPickFavourites}
        >
          Favourites
        </button>
      </div>
      {showingFavourites ? (
        <ScrollOfShelves
          key="favourites"
          emptyText="No favourites yet"
          entries={collectFavouriteShelves(library).map((shelf) => ({
            id: shelf.key,
            name: shelf.name,
            count: shelf.entries.length,
            onPick: () =>
              document
                .getElementById(favouriteShelfAnchor(shelf))
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' }),
          }))}
        />
      ) : (
        active && (
          <ScrollOfShelves
            key={active.id}
            emptyText="No shelves yet"
            entries={active.shelves.map((shelf: Shelf) => ({
              id: shelf.id,
              name: shelf.name,
              count:
                shelf.kind === 'references'
                  ? library.references.images.length
                  : shelf.items.length,
              current: shelf.id === currentShelfId,
              onPick: () => onPickShelf(active, shelf.id),
            }))}
          />
        )
      )}
      <button
        type="button"
        className="sidebar-search"
        title="Search your library (press /)"
        onClick={onSearch}
      >
        🔍 Search
        <kbd aria-hidden="true">/</kbd>
      </button>
      <div className="sidebar-add-line">
        {active && openForm !== 'section' && (
          <AddShelfForm
            onAdd={(name, holds) => onAddShelf(active, name, holds)}
            onOpenChange={(open) => setOpenForm(open ? 'shelf' : null)}
          />
        )}
        {openForm !== 'shelf' && (
          <AddNameForm
            label="section"
            onAdd={onAddSection}
            onOpenChange={(open) => setOpenForm(open ? 'section' : null)}
          />
        )}
      </div>
      <div className="sidebar-ambience">
        <AtmospherePicker background={background} onChange={onChangeBackground} />
        <AmbienceToggle />
      </div>
      <div className="sidebar-backup">
        <button
          type="button"
          className="text-button"
          title="Everything you've changed in the last 30 days"
          onClick={onOpenHistory}
        >
          History
        </button>
        <button
          type="button"
          className="text-button"
          aria-label="Back up library"
          title="Save a backup file of your whole library"
          onClick={onBackUp}
        >
          Back up
        </button>
        <label className="text-button sidebar-restore" title="Load your library from a backup file">
          Restore
          <input
            type="file"
            aria-label="Restore from backup"
            accept=".json,application/json"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) onRestore(file)
              // Clears the choice so picking the same file again still works.
              event.target.value = ''
            }}
          />
        </label>
      </div>
    </nav>
  )
}

interface ScrollEntry {
  id: string
  name: string
  count: number
  current?: boolean
  onPick: () => void
}

interface ScrollOfShelvesProps {
  entries: ScrollEntry[]
  emptyText: string
}

/**
 * Shelves written on a scroll under the circle: the chosen section's, or the
 * ones holding favourites. It is remounted whenever that changes (see its
 * key), so it unrolls again on each switch.
 */
function ScrollOfShelves({ entries, emptyText }: ScrollOfShelvesProps) {
  if (entries.length === 0) {
    return <p className="sidebar-empty">{emptyText}</p>
  }
  return (
    <div className="circle-shelves circle-shelves-scroll unfurl">
      <div className="scroll-paper">
        <ul>
          {entries.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                className="circle-shelf"
                aria-current={entry.current ? 'page' : undefined}
                onClick={entry.onPick}
              >
                <span className="sidebar-shelf-name">{entry.name}</span>
                <span className="sidebar-count">{entry.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
