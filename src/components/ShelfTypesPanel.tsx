import { useState, type FormEvent } from 'react'
import { shelfTypeProblem, type Shelf } from '../library'
import { SEARCH_TYPES } from '../titleSearch'

interface ShelfTypesPanelProps {
  shelf: Shelf
  onAddType: (type: string) => void
  onRemoveType: (type: string) => void
  onClose: () => void
}

/**
 * The types a shelf offers when adding an item (like Anime or Movie), each
 * removable with ×, and a box to add more. Removing a type leaves items
 * that already have it alone.
 */
export function ShelfTypesPanel({
  shelf,
  onAddType,
  onRemoveType,
  onClose,
}: ShelfTypesPanelProps) {
  const [draft, setDraft] = useState('')
  const [problem, setProblem] = useState<string | undefined>(undefined)

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const found = shelfTypeProblem(shelf, draft)
    if (found !== undefined) {
      setProblem(found)
      return
    }
    onAddType(draft)
    setDraft('')
  }

  return (
    <div className="shelf-types" role="group" aria-label={`Types on ${shelf.name}`}>
      {shelf.types.length === 0 ? (
        <p className="shelf-types-empty">
          No types yet. Add some to choose one for each item, like Show or Movie.
        </p>
      ) : (
        <ul className="shelf-types-list">
          {shelf.types.map((type) => (
            <li key={type} className="shelf-type">
              <span>{type}</span>
              {type in SEARCH_TYPES && (
                <span className="shelf-type-note">powers title search</span>
              )}
              <button
                type="button"
                className="icon-button shelf-type-remove"
                aria-label={`Remove type ${type}`}
                onClick={() => onRemoveType(type)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form className="shelf-types-add" onSubmit={handleSubmit}>
        <input
          aria-label="New type name"
          placeholder="New type"
          value={draft}
          aria-invalid={problem !== undefined}
          onChange={(event) => {
            setDraft(event.target.value)
            setProblem(undefined)
          }}
        />
        <button type="submit" className="secondary-button">
          + Add type
        </button>
        {problem && <span className="field-error">{problem}</span>}
      </form>
      <button type="button" className="text-button shelf-types-done" onClick={onClose}>
        Done
      </button>
    </div>
  )
}
