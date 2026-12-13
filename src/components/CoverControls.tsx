import { CoverUploadButton } from './CoverUploadButton'
import { EditLinkField } from './EditLinkField'

interface CoverControlsProps {
  /** "cover" for items, "picture" for artists. */
  noun: 'cover' | 'picture'
  /** The current picture link, or '' if there is none. */
  link: string
  /** True if there's any picture (uploaded or linked) to remove. */
  hasPicture: boolean
  onUpload: (file: File) => void
  onSaveLink: (link: string) => void
  onRemove: () => void
}

/** Upload a picture, set one from a web address, or remove it, for a cover or an artist. */
export function CoverControls({
  noun,
  link,
  hasPicture,
  onUpload,
  onSaveLink,
  onRemove,
}: CoverControlsProps) {
  const label = noun === 'cover' ? 'Cover' : 'Picture'
  return (
    <div className="cover-controls">
      <CoverUploadButton
        label={noun === 'cover' ? 'Upload cover image' : 'Upload picture'}
        onFile={onUpload}
      />
      <EditLinkField
        value={link}
        label={noun === 'cover' ? 'Cover image link' : 'Picture link'}
        buttonText={`✎ ${label} link`}
        invalidMessage="Paste an image address starting with https://"
        onSave={onSaveLink}
      />
      {hasPicture && (
        <button type="button" className="text-button cover-remove" onClick={onRemove}>
          Remove picture
        </button>
      )}
    </div>
  )
}
