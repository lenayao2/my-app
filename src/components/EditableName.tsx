import { useState, type KeyboardEvent } from 'react'

interface EditableNameProps {
  name: string
  /** What is being named, used in button labels, e.g. "shelf". */
  label: string
  onRename: (newName: string) => void
  headingLevel: 'h2' | 'h3' | 'h4'
  /** Lets a pop-up use the heading as its name. */
  headingId?: string
}

/** A heading with a Rename button that turns it into a text box. */
export function EditableName({
  name,
  label,
  onRename,
  headingLevel: Heading,
  headingId,
}: EditableNameProps) {
  const [draft, setDraft] = useState<string | null>(null)

  const finish = () => {
    if (draft !== null && draft.trim() !== '') {
      onRename(draft)
    }
    setDraft(null)
  }

  const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') finish()
    if (event.key === 'Escape') {
      // Cancels the rename only, without also closing a pop-up around it.
      event.stopPropagation()
      setDraft(null)
    }
  }

  if (draft !== null) {
    return (
      <input
        className={`rename-input rename-input-${Heading}`}
        aria-label={`New ${label} name`}
        value={draft}
        autoFocus
        onChange={(event) => setDraft(event.target.value)}
        onBlur={finish}
        onKeyDown={handleKey}
      />
    )
  }

  return (
    <div className="editable-name">
      <Heading id={headingId}>{name}</Heading>
      <button
        type="button"
        className="icon-button"
        aria-label={`Rename ${label} ${name}`}
        title={`Rename ${label}`}
        onClick={() => setDraft(name)}
      >
        ✎
      </button>
    </div>
  )
}
