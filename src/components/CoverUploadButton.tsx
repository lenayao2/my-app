import { IMAGE_TYPES } from '../imageStore'

interface CoverUploadButtonProps {
  /** e.g. "Upload cover image". */
  label: string
  onFile: (file: File) => void
}

/** A button that opens the file picker for one picture, like a cover. */
export function CoverUploadButton({ label, onFile }: CoverUploadButtonProps) {
  return (
    <label className="text-button cover-upload-button">
      {label}
      <input
        type="file"
        accept={IMAGE_TYPES.join(',')}
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) onFile(file)
          // Clears the choice so picking the same file again still works.
          event.target.value = ''
        }}
      />
    </label>
  )
}
