interface FolderSelectProps {
  /** The dropdown's name for screen readers, e.g. "Move selected to". */
  label: string
  /** Shown before a folder is picked, e.g. "Move to…". */
  placeholder: string
  choices: { id: string; label: string }[]
  onPick: (folderId: string) => void
  disabled?: boolean
}

/** A dropdown of folders (with their full paths) that acts as soon as one is picked. */
export function FolderSelect({ label, placeholder, choices, onPick, disabled }: FolderSelectProps) {
  return (
    <select
      className="folder-select"
      aria-label={label}
      value=""
      disabled={disabled || choices.length === 0}
      onChange={(event) => event.target.value && onPick(event.target.value)}
    >
      <option value="">{placeholder}</option>
      {choices.map((choice) => (
        <option key={choice.id} value={choice.id}>
          {choice.label}
        </option>
      ))}
    </select>
  )
}
