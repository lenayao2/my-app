import { useState, type FormEvent } from 'react'
import {
  allReferenceTags,
  folderChoices,
  folderLabel,
  platformName,
  type ReferenceImage,
  type References,
} from '../library'
import { colourName, type ColourFamily } from '../colours'
import { useImageUrl } from '../useImageUrl'
import { EditLinkField } from './EditLinkField'
import { EditableName } from './EditableName'
import { FolderSelect } from './FolderSelect'
import { InlineConfirm } from './InlineConfirm'
import { useBackdropClose } from '../useBackdropClose'

interface ReferenceImageDialogProps {
  image: ReferenceImage
  references: References
  onClose: () => void
  onAddToFolder: (folderId: string) => void
  /** Takes it out of the folder being looked at, leaving its other folders. */
  onRemoveFromFolder: () => void
  /** Removes it from every folder. */
  onDelete: () => void
  onSetSource: (sourceUrl: string) => void
  onSetNote: (note: string) => void
  onAddTag: (tag: string) => void
  onRemoveTag: (tag: string) => void
  onRename: (name: string) => void
  /** False while finding by tag, where there's no "this folder" to remove it from. */
  inFolder: boolean
  /** Shows every image with this tag. */
  onShowTag: (tag: string) => void
  /** Opens one of the folders the image is in. */
  onShowFolder: (folderId: string) => void
  /** Finds other images where one of this image's colours stands out. */
  onShowColour: (colour: ColourFamily) => void
}

/**
 * A reference image shown large on the left, with its details on the right:
 * source link, tags, note, the folders it sits in, and ways to add it to
 * another folder, take it out of this one, or delete it.
 */
export function ReferenceImageDialog({
  image,
  references,
  onClose,
  onAddToFolder,
  onRemoveFromFolder,
  onDelete,
  onSetSource,
  onSetNote,
  onAddTag,
  onRemoveTag,
  onRename,
  inFolder,
  onShowTag,
  onShowFolder,
  onShowColour,
}: ReferenceImageDialogProps) {
  const url = useImageUrl(image.id)
  /** Shows "Saved" once something has been typed in the note. */
  const [noteSaved, setNoteSaved] = useState(false)
  const tags = image.tags ?? []
  const otherFolders = folderChoices(references).filter(
    (choice) => !image.folderIds.includes(choice.id),
  )

  const backdropClose = useBackdropClose(onClose)

  return (
    <div className="dialog-backdrop" {...backdropClose}>
      <div
        className="dialog reference-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reference-dialog-heading"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => event.key === 'Escape' && onClose()}
      >
        <button
          type="button"
          className="icon-button dialog-close"
          aria-label="Close"
          autoFocus
          onClick={onClose}
        >
          ×
        </button>
        <div className="reference-dialog-image">
          {url ? (
            <img src={url} alt={image.name} />
          ) : (
            <p className="detail-note">
              {url === null ? 'This image file isn’t in this browser.' : 'Loading…'}
            </p>
          )}
        </div>

        <div className="reference-dialog-details">
          <EditableName
            name={image.name}
            label="image"
            headingLevel="h2"
            headingId="reference-dialog-heading"
            onRename={onRename}
          />
          {image.colours !== undefined && image.colours.length > 0 && (
            <div className="colour-dots" role="group" aria-label="Main colours">
              {image.colours.map((colour) => (
                <button
                  key={colour.family}
                  type="button"
                  className="colour-dot"
                  aria-label={`Find ${colourName(colour.family)} images`}
                  title={`${colourName(colour.family)}, ${Math.round(colour.share * 100)}% of it`}
                  style={{ background: colour.hex }}
                  onClick={() => onShowColour(colour.family)}
                />
              ))}
            </div>
          )}

          <div className="reference-dialog-columns">
            <div className="detail-field reference-field-source">
              <span className="detail-label">Source</span>
              {image.sourceUrl ? (
                <a
                  className="primary-button detail-link"
                  href={image.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  title={`Open on ${platformName(image.sourceUrl)}`}
                >
                  Open source ↗
                </a>
              ) : (
                <p className="detail-note">No source link added.</p>
              )}
              <EditLinkField
                value={image.sourceUrl ?? ''}
                label="Source link"
                buttonText={image.sourceUrl ? '✎ Edit source link' : '✎ Add source link'}
                invalidMessage="Paste a web address starting with https://"
                onSave={onSetSource}
              />
            </div>

            <div className="detail-field reference-field-tags">
              <span className="detail-label">Tags</span>
              {tags.length > 0 && (
                <ul className="reference-tags" aria-label="Tags">
                  {tags.map((tag) => (
                    <li key={tag}>
                      <button
                        type="button"
                        className="reference-tag-find"
                        aria-label={`Show images tagged ${tag}`}
                        title={`Show every image tagged ${tag}`}
                        onClick={() => onShowTag(tag)}
                      >
                        {tag}
                      </button>
                      <button
                        type="button"
                        className="icon-button reference-tag-remove"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => onRemoveTag(tag)}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <TagPicker
                choices={allReferenceTags(references).filter((tag) => !tags.includes(tag))}
                onAdd={onAddTag}
              />
            </div>
            <div className="detail-field reference-field-folders">
              <span className="detail-label">Folders</span>
              <ul className="reference-folders">
                {image.folderIds.map((folderId) => (
                  <li key={folderId}>
                    <button
                      type="button"
                      className="reference-tag-find"
                      aria-label={`Go to folder ${folderLabel(references, folderId)}`}
                      title="Open this folder"
                      onClick={() => onShowFolder(folderId)}
                    >
                      {folderLabel(references, folderId)}
                    </button>
                  </li>
                ))}
              </ul>
              <FolderSelect
                label="Add to folder"
                placeholder="+ Add to folder…"
                choices={otherFolders}
                onPick={onAddToFolder}
              />
            </div>
          </div>

          <div className="detail-field detail-notes">
            <label className="detail-label" htmlFor="reference-notes">
              My notes
            </label>
            <textarea
              id="reference-notes"
              rows={3}
              placeholder="What to study in it, who it's for…"
              value={image.note ?? ''}
              onChange={(event) => {
                onSetNote(event.target.value)
                setNoteSaved(true)
              }}
            />
            <span className="detail-note-status" aria-live="polite">
              {noteSaved && 'Saved'}
            </span>
          </div>

          <div className="reference-dialog-actions">
            {inFolder && (
              <InlineConfirm
                label="Remove from this folder"
                className="secondary-button"
                question="It’s only in this folder, so removing it deletes it."
                needsConfirm={image.folderIds.length === 1}
                onConfirm={onRemoveFromFolder}
              />
            )}
            <InlineConfirm
              label="Delete image"
              question="Delete everywhere?"
              onConfirm={onDelete}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

/** The dropdown choice that opens a box for typing a brand-new tag. */
const NEW_TAG = 'new-tag'

interface TagPickerProps {
  /** Tags used on other images, not yet on this one. */
  choices: string[]
  onAdd: (tag: string) => void
}

/**
 * A "+ Add tag…" dropdown, like the folders one: tags already used are
 * picked straight from it, and "New tag…" opens a box to type a new one.
 */
function TagPicker({ choices, onAdd }: TagPickerProps) {
  const [draft, setDraft] = useState<string | null>(null)

  if (draft !== null) {
    const handleSubmit = (event: FormEvent) => {
      event.preventDefault()
      if (draft.trim() !== '') onAdd(draft)
      setDraft(null)
    }
    return (
      <form className="reference-tag-new" onSubmit={handleSubmit}>
        <input
          aria-label="New tag name"
          placeholder="New tag, like hands or lighting"
          value={draft}
          autoFocus
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              // Closes only this box, not the whole pop-up.
              event.stopPropagation()
              setDraft(null)
            }
          }}
        />
        <button type="submit" className="primary-button">
          Add
        </button>
        <button type="button" className="secondary-button" onClick={() => setDraft(null)}>
          Cancel
        </button>
      </form>
    )
  }

  return (
    <select
      className="folder-select"
      aria-label="Add tag"
      value=""
      onChange={(event) => {
        const picked = event.target.value
        if (picked === NEW_TAG) setDraft('')
        else if (picked !== '') onAdd(picked)
      }}
    >
      <option value="">+ Add tag…</option>
      {choices.map((tag) => (
        <option key={tag} value={tag}>
          {tag}
        </option>
      ))}
      <option value={NEW_TAG}>New tag…</option>
    </select>
  )
}
