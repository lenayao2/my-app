// Backing up the library to a file on Lena's computer, and restoring it,
// so a browser wiping its storage can't lose everything again. The file
// holds the library and, written as text, every reference image.

import type { Library, Shelf } from './library'
import { upgradeToCurrent } from './storage'

/** Marks a file as one of this app's backups. */
const BACKUP_APP = 'my-library'

interface BackupFile {
  app: typeof BACKUP_APP
  savedAt: string
  library: Library
  /** Reference image files by id, as data: addresses (from imageStore's exportImages). */
  images?: Record<string, string>
}

export interface RestoredBackup {
  library: Library
  /** Reference image files by id; empty for backups made before images were included. */
  images: Record<string, string>
}

export function createBackupFile(library: Library, images: Record<string, string> = {}): string {
  const backup: BackupFile = {
    app: BACKUP_APP,
    savedAt: new Date().toISOString(),
    library,
    images,
  }
  return JSON.stringify(backup, null, 2)
}

/** Keeps only entries that look like images written as text. */
function imagesIn(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null) return {}
  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] =>
        typeof entry[1] === 'string' && entry[1].startsWith('data:image/'),
    ),
  )
}

/**
 * Reads a backup file's text. Also accepts a bare saved library, in any
 * format the app has used, and upgrades it to the current one.
 */
export function readBackupFile(text: string): RestoredBackup | { error: string } {
  const notABackup = { error: "That file isn't a library backup, so nothing was changed." }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return notABackup
  }
  const isBackup =
    typeof parsed === 'object' && parsed !== null && (parsed as BackupFile).app === BACKUP_APP
  const library = upgradeToCurrent(isBackup ? (parsed as BackupFile).library : parsed)
  if (!library) return notABackup
  return { library, images: isBackup ? imagesIn((parsed as BackupFile).images) : {} }
}

/** How many items the library holds, including ones inside artist pages. */
export function countItems(library: Library): number {
  const count = (shelves: Shelf[]): number =>
    shelves.reduce(
      (total, shelf) =>
        total +
        shelf.items.reduce((sum, item) => sum + 1 + count(item.profile?.shelves ?? []), 0),
      0,
    )
  return library.sections.reduce((total, section) => total + count(section.shelves), 0)
}

export function backupFileName(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `my-library-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}

/** The "Save as" window some browsers offer (Chrome, Edge); not in every browser's types yet. */
type SaveFilePicker = (options: {
  suggestedName: string
  types: { description: string; accept: Record<string, string[]> }[]
}) => Promise<{
  createWritable: () => Promise<{ write: (data: Blob) => Promise<void>; close: () => Promise<void> }>
}>

/**
 * Saves the backup: with a "Save as" window where the browser has one, so
 * Lena picks the folder, otherwise as a normal download. Returns false if
 * Lena cancelled the "Save as" window.
 */
export async function saveBackupFile(text: string, fileName: string): Promise<boolean> {
  const blob = new Blob([text], { type: 'application/json' })
  const picker = (window as Window & { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker
  if (picker) {
    try {
      const handle = await picker({
        suggestedName: fileName,
        types: [{ description: 'Library backup', accept: { 'application/json': ['.json'] } }],
      })
      const writable = await handle.createWritable()
      await writable.write(blob)
      await writable.close()
      return true
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false
      // Any other problem with the "Save as" window: fall back to a normal download.
    }
  }
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
  return true
}
