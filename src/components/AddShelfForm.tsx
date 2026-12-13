import { useState } from 'react'
import type { ShelfKind } from '../library'
import { AddNameForm } from './AddNameForm'

export type ShelfHolds = Exclude<ShelfKind, 'references'>

const HOLDS: { value: ShelfHolds; label: string; hint: string }[] = [
  { value: 'media', label: 'Items', hint: 'Shows, books, games… with a status and rating' },
  { value: 'artists', label: 'Artists', hint: 'Each opens a page with links and their shelves' },
  { value: 'links', label: 'Links', hint: 'Just a name, picture, and link, like websites' },
]

interface AddShelfFormProps {
  onAdd: (name: string, holds: ShelfHolds) => void
  /** Told when the form opens (true) or closes (false). */
  onOpenChange?: (open: boolean) => void
}

/** "+ New shelf", asking for the name and what the shelf holds (items by default). */
export function AddShelfForm({ onAdd, onOpenChange }: AddShelfFormProps) {
  const [holds, setHolds] = useState<ShelfHolds>('media')

  return (
    <AddNameForm
      label="shelf"
      onAdd={(name) => onAdd(name, holds)}
      onOpenChange={(open) => {
        if (!open) setHolds('media')
        onOpenChange?.(open)
      }}
    >
      <div className="shelf-holds" role="radiogroup" aria-label="Holds">
        <span className="shelf-holds-label">Holds</span>
        {HOLDS.map((choice) => (
          <label key={choice.value} title={choice.hint}>
            <input
              type="radio"
              name="holds"
              value={choice.value}
              checked={holds === choice.value}
              onChange={() => setHolds(choice.value)}
            />
            {choice.label}
          </label>
        ))}
      </div>
    </AddNameForm>
  )
}
