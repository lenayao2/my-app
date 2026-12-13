import { useState, type FormEvent, type ReactNode } from 'react'

interface AddNameFormProps {
  /** What is being added, e.g. "section". */
  label: string
  onAdd: (name: string) => void
  /** Told when the name box opens (true) or closes (false). */
  onOpenChange?: (open: boolean) => void
  /** Extra choices shown with the name box, like what a new shelf holds. */
  children?: ReactNode
}

/** A "+ New ___" button that opens a small text box for the new name. */
export function AddNameForm({ label, onAdd, onOpenChange, children }: AddNameFormProps) {
  const [draft, setDraftState] = useState<string | null>(null)
  const setDraft = (next: string | null) => {
    if ((next === null) !== (draft === null)) onOpenChange?.(next !== null)
    setDraftState(next)
  }

  if (draft === null) {
    return (
      <button type="button" className="text-button add-name-button" onClick={() => setDraft('')}>
        + New {label}
      </button>
    )
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (draft.trim() !== '') {
      onAdd(draft)
      setDraft(null)
    }
  }

  return (
    <form className="add-name-form" onSubmit={handleSubmit}>
      <input
        aria-label={`New ${label} name`}
        placeholder={`${label[0].toUpperCase()}${label.slice(1)} name`}
        value={draft}
        autoFocus
        onChange={(event) => setDraftState(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && setDraft(null)}
      />
      {children}
      <button type="submit" className="primary-button" disabled={draft.trim() === ''}>
        Add
      </button>
      <button type="button" className="secondary-button" onClick={() => setDraft(null)}>
        Cancel
      </button>
    </form>
  )
}
