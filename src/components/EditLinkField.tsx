import { useState, type FormEvent } from 'react'
import { isWebUrl } from '../library'

interface EditLinkFieldProps {
  /** The address being edited, or '' if there is none yet. */
  value: string
  /** The box's label, e.g. "Cover image link". */
  label: string
  /** The button that opens the box, e.g. "✎ Cover link". */
  buttonText: string
  /** Shown under the box when the text isn't a web address. */
  invalidMessage: string
  /** Saves the new address; '' removes it. */
  onSave: (value: string) => void
}

/**
 * A small button that opens a box for changing a web address. Only real
 * addresses (or an empty box, which removes it) are saved; Escape or
 * Cancel closes the box without changing anything.
 */
export function EditLinkField({
  value,
  label,
  buttonText,
  invalidMessage,
  onSave,
}: EditLinkFieldProps) {
  const [draft, setDraft] = useState<string | null>(null)
  const [invalid, setInvalid] = useState(false)

  const close = () => {
    setDraft(null)
    setInvalid(false)
  }

  if (draft === null) {
    return (
      <button
        type="button"
        className="text-button edit-link-button"
        onClick={() => setDraft(value)}
      >
        {buttonText}
      </button>
    )
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    const address = draft.trim()
    if (address !== '' && !isWebUrl(address)) {
      setInvalid(true)
      return
    }
    onSave(address)
    close()
  }

  return (
    <form className="edit-link-form" onSubmit={handleSubmit}>
      <input
        aria-label={label}
        value={draft}
        placeholder="https://"
        autoFocus
        aria-invalid={invalid}
        onChange={(event) => {
          setDraft(event.target.value)
          setInvalid(false)
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            // Closes only this box, not the whole pop-up.
            event.stopPropagation()
            close()
          }
        }}
      />
      {invalid && <span className="field-error">{invalidMessage}</span>}
      <div className="edit-link-actions">
        <button type="submit" className="primary-button">
          Save
        </button>
        <button type="button" className="secondary-button" onClick={close}>
          Cancel
        </button>
      </div>
    </form>
  )
}
