// Keeps reference image files in the browser's larger storage (IndexedDB),
// which holds hundreds of megabytes, unlike localStorage's ~5 MB. Each file
// is stored once, under its image's id; the library (storage.ts) keeps the
// image's name and folders.

import { createId, type ReferenceImage } from './library'

/** The kinds of file that can be added; browsers show all of these. */
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

const DATABASE_NAME = 'art-library-images'
const STORE_NAME = 'images'

/** What is stored for each image: its bytes and kind (e.g. image/png). */
interface StoredImage {
  type: string
  data: ArrayBuffer
}

let database: Promise<IDBDatabase> | null = null
let databaseFactory: IDBFactory | null = null

function openDatabase(): Promise<IDBDatabase> {
  // A new storage (as each test gets) needs a new connection.
  if (database === null || databaseFactory !== indexedDB) {
    databaseFactory = indexedDB
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  return database
}

/** Runs one request against the image store and waits for its answer. */
async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const request = run(db.transaction(STORE_NAME, mode).objectStore(STORE_NAME))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

/** Reads a file's bytes, in browsers and in tests alike. */
function readBytes(file: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as ArrayBuffer)
    reader.onerror = () => reject(reader.error)
    reader.readAsArrayBuffer(file)
  })
}

/** Files saved during this visit, which the clean-up below never touches. */
const savedThisVisit = new Set<string>()

export async function saveImage(id: string, file: Blob): Promise<void> {
  savedThisVisit.add(id)
  const stored: StoredImage = { type: file.type, data: await readBytes(file) }
  await withStore('readwrite', (store) => store.put(stored, id))
}

export interface SavedFiles {
  /** The images saved, ready to add to the library. */
  added: Pick<ReferenceImage, 'id' | 'name' | 'addedAt' | 'width' | 'height'>[]
  /** How many files weren't images. */
  skipped: number
  /** True if any image couldn't be saved, e.g. because storage is full. */
  failed: boolean
}

/**
 * An image's size, read as it's added so the grid can place it right away.
 * Empty where the browser can't read it (the grid then measures it on load).
 */
async function imageSize(file: Blob): Promise<{ width?: number; height?: number }> {
  if (typeof createImageBitmap !== 'function') return {}
  try {
    const bitmap = await createImageBitmap(file)
    const size = { width: bitmap.width, height: bitmap.height }
    bitmap.close()
    return size
  } catch {
    return {}
  }
}

/** Saves the image files among those given, each under a new id, skipping other files. */
export async function saveImageFiles(files: File[]): Promise<SavedFiles> {
  const accepted = files.filter((file) => IMAGE_TYPES.includes(file.type))
  const result: SavedFiles = { added: [], skipped: files.length - accepted.length, failed: false }
  for (const file of accepted) {
    const id = createId()
    try {
      await saveImage(id, file)
      result.added.push({
        id,
        name: file.name || 'Pasted image',
        addedAt: Date.now(),
        ...(await imageSize(file)),
      })
    } catch {
      result.failed = true
    }
  }
  return result
}

/** The image file, or undefined if it isn't in this browser (e.g. after a restore elsewhere). */
export async function loadImage(id: string): Promise<Blob | undefined> {
  const stored = await withStore<StoredImage | undefined>('readonly', (store) => store.get(id))
  return stored === undefined ? undefined : new Blob([stored.data], { type: stored.type })
}

/**
 * Deletes stored files that no image in the library uses any more. Deleting
 * an image only removes it from the library, so Undo can bring it back;
 * its file is cleaned up here, the next time the app starts.
 */
export async function removeUnusedImages(usedIds: Set<string>): Promise<void> {
  const storedIds = await withStore('readonly', (store) => store.getAllKeys())
  for (const id of storedIds) {
    if (typeof id === 'string' && !usedIds.has(id) && !savedThisVisit.has(id)) {
      await withStore('readwrite', (store) => store.delete(id))
    }
  }
}

/** A stored image written as text (a data: address), so it can go inside a backup file. */
function asText(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(file)
  })
}

/** Turns the text written by asText back into an image file. */
function fromText(text: string): Blob | undefined {
  const match = /^data:([^;,]+);base64,(.*)$/s.exec(text)
  if (match === null) return undefined
  const bytes = Uint8Array.from(atob(match[2]), (character) => character.charCodeAt(0))
  return new Blob([bytes], { type: match[1] })
}

/** Every stored image with these ids, as text for a backup file; missing ones are left out. */
export async function exportImages(ids: string[]): Promise<Record<string, string>> {
  const images: Record<string, string> = {}
  for (const id of ids) {
    const file = await loadImage(id)
    if (file !== undefined) images[id] = await asText(file)
  }
  return images
}

/** Puts images from a backup file back into storage, under their own ids. */
export async function importImages(images: Record<string, string>): Promise<void> {
  for (const [id, text] of Object.entries(images)) {
    const file = fromText(text)
    if (file !== undefined) await saveImage(id, file)
  }
}
