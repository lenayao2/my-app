import { useEffect } from 'react'

/**
 * Calls onImage with an image pasted anywhere (⌘V) while it's in use, even
 * with a text box focused, since a pasted picture can't go in a text box.
 * Pastes of plain text are left alone.
 */
export function useImagePaste(onImage: (file: File) => void) {
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const file = Array.from(event.clipboardData?.files ?? []).find((pasted) =>
        pasted.type.startsWith('image/'),
      )
      if (file === undefined) return
      event.preventDefault()
      onImage(file)
    }
    document.addEventListener('paste', handlePaste)
    return () => document.removeEventListener('paste', handlePaste)
  }, [onImage])
}
