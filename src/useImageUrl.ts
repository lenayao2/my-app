import { useEffect, useState } from 'react'
import { loadImage } from './imageStore'

/** Addresses being made for stored images, so each file is read only once. */
const pending = new Map<string, Promise<string | null>>()
/** Addresses already made, so a card redrawn elsewhere shows its picture at once. */
const ready = new Map<string, string | null>()

function imageUrl(id: string): Promise<string | null> {
  let url = pending.get(id)
  if (url === undefined) {
    url = loadImage(id)
      .then((file) => (file === undefined ? null : URL.createObjectURL(file)))
      .catch(() => null)
      .then((made) => {
        ready.set(id, made)
        return made
      })
    pending.set(id, url)
  }
  return url
}

/** Forgets what's known about these images, e.g. after a backup puts them back into storage. */
export function forgetImageUrls(ids: string[]) {
  for (const id of ids) {
    pending.delete(id)
    ready.delete(id)
  }
}

/**
 * A displayable address for a stored reference image: undefined while it
 * loads, null if the file isn't in this browser.
 */
export function useImageUrl(id: string | undefined): string | null | undefined {
  const [loaded, setLoaded] = useState<{ id: string; url: string | null } | undefined>()

  useEffect(() => {
    if (id === undefined || ready.has(id)) return
    let current = true
    void imageUrl(id).then((url) => {
      if (current) setLoaded({ id, url })
    })
    return () => {
      current = false
    }
  }, [id])

  if (id === undefined) return undefined
  if (ready.has(id)) return ready.get(id)
  return loaded?.id === id ? loaded.url : undefined
}

/**
 * What to show as an item's cover: the picture Lena uploaded, if any, or
 * else the cover link. '' while an uploaded picture loads, or if there's none.
 */
export function useCoverUrl(item: { coverUrl: string; coverImageId?: string }): string {
  const uploaded = useImageUrl(item.coverImageId)
  return item.coverImageId === undefined ? item.coverUrl : (uploaded ?? '')
}
