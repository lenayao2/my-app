// Finding anything in Lena's library by typing part of its name: items on
// shelves, artists and what's on their pages, and reference images (by
// name or tag). Notes, items' links, and reference images' source links
// are searched too, with the result saying why it matched. Searching only reads the
// library; it never changes it.

import {
  folderLabel,
  shelfKind,
  type LibraryItem,
  type ReferenceImage,
  type Library,
  type Section,
  type Shelf,
} from './library'

interface BaseResult {
  /** The name shown for the result. */
  title: string
  /** Where it lives, e.g. "Watch › Animation". */
  where: string
  /** Why it matched, when not by its name: e.g. 'Source: artstation.com'. */
  because?: string
}

export type SearchResult = BaseResult &
  (
    | { kind: 'item'; item: LibraryItem; shelf: Shelf; section: Section }
    | { kind: 'artist'; item: LibraryItem; shelf: Shelf; section: Section }
    | {
        kind: 'artistItem'
        item: LibraryItem
        artist: LibraryItem
        shelf: Shelf
        section: Section
      }
    | { kind: 'reference'; image: ReferenceImage }
  )

/** The most results shown, so a short search stays quick to read. */
const MAX_RESULTS = 30

/** How much of a note to show around the matching words. */
const BEFORE = 20
const AFTER = 24

/** The part of a note around the search, cut at whole words: 'Note: “…the pose of…”'. */
function noteExcerpt(note: string, query: string): string {
  const at = Math.max(0, note.toLowerCase().indexOf(query.trim().toLowerCase()))
  let start = Math.max(0, at - BEFORE)
  let end = Math.min(note.length, at + query.trim().length + AFTER)
  if (start > 0) start = note.indexOf(' ', start) + 1
  if (end < note.length) end = Math.max(note.lastIndexOf(' ', end), at + query.trim().length)
  const excerpt = note.slice(start, end).trim()
  return `Note: “${start > 0 ? '…' : ''}${excerpt}${end < note.length ? '…' : ''}”`
}

/** A source link shown by its site, e.g. "artstation.com". */
function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

/** Lowercase, without accents, so "Pokémon" matches "pokemon". */
function simplify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

/** Everything whose name (or, for references, a tag) contains the search, best matches first. */
export function searchLibrary(library: Library, query: string): SearchResult[] {
  const wanted = simplify(query.trim())
  if (wanted === '') return []
  const matches = (text: string) => simplify(text).includes(wanted)
  const results: SearchResult[] = []
  /** Matched by name (no reason needed), by note or link (with why), or not at all. */
  const whyItemMatches = (item: LibraryItem): { because?: string } | null => {
    if (matches(item.title)) return {}
    if (item.note && matches(item.note)) return { because: noteExcerpt(item.note, query) }
    if (item.link && matches(item.link)) return { because: `Link: ${siteOf(item.link)}` }
    return null
  }

  for (const section of library.sections) {
    for (const shelf of section.shelves) {
      const where = `${section.name} › ${shelf.name}`
      const isArtists = shelfKind(shelf, section) === 'artists'
      for (const item of shelf.items) {
        const because = whyItemMatches(item)
        if (because !== null) {
          const kind = isArtists ? 'artist' : 'item'
          results.push({ kind, item, shelf, section, title: item.title, where, ...because })
        }
        for (const inner of item.profile?.shelves ?? []) {
          for (const innerItem of inner.items) {
            const innerBecause = whyItemMatches(innerItem)
            if (innerBecause === null) continue
            results.push({
              kind: 'artistItem',
              item: innerItem,
              artist: item,
              shelf: inner,
              section,
              title: innerItem.title,
              where: `${where} › ${item.title} › ${inner.name}`,
              ...innerBecause,
            })
          }
        }
      }
    }
  }

  for (const image of library.references.images) {
    let because: string | undefined
    if (matches(image.name) || (image.tags ?? []).some(matches)) because = undefined
    else if (image.note && matches(image.note)) because = noteExcerpt(image.note, query)
    else if (image.sourceUrl && matches(image.sourceUrl)) {
      because = `Source: ${siteOf(image.sourceUrl)}`
    } else continue
    results.push({
      kind: 'reference',
      image,
      title: image.name,
      where: folderLabel(library.references, image.folderIds[0]),
      ...(because === undefined ? {} : { because }),
    })
  }

  // Names that start with the search come first, then other name matches, then
  // matches found only in notes or sources; otherwise the library's own order.
  const rank = (result: SearchResult) =>
    result.because !== undefined ? 2 : simplify(result.title).startsWith(wanted) ? 0 : 1
  return results
    .map((result, index) => ({ result, index }))
    .sort((a, b) => rank(a.result) - rank(b.result) || a.index - b.index)
    .slice(0, MAX_RESULTS)
    .map(({ result }) => result)
}
