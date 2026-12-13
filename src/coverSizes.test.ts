import { describe, expect, it } from 'vitest'
import { shelfCoverUrl } from './coverSizes'

describe('shelfCoverUrl', () => {
  it("asks each site for a cover sized for a shelf instead of the full-size one", () => {
    const cases: [string, string][] = [
      [
        'https://static.tvmaze.com/uploads/images/original_untouched/548/1371406.jpg',
        'https://static.tvmaze.com/uploads/images/medium_portrait/548/1371406.jpg',
      ],
      [
        'https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx154587-n1fmjRv4JQUd.jpg',
        'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx154587-n1fmjRv4JQUd.jpg',
      ],
      [
        'https://media.kitsu.app/anime/poster_images/46474/large.jpg',
        'https://media.kitsu.app/anime/poster_images/46474/small.jpg',
      ],
      [
        'https://media.rawg.io/media/games/c3a/c3a8a1b3b4b4d.jpg',
        'https://media.rawg.io/media/resize/420/-/games/c3a/c3a8a1b3b4b4d.jpg',
      ],
      [
        'https://covers.openlibrary.org/b/id/12345-L.jpg',
        'https://covers.openlibrary.org/b/id/12345-M.jpg',
      ],
    ]
    for (const [full, shelf] of cases) expect(shelfCoverUrl(full)).toBe(shelf)
  })

  it('leaves other addresses, and uploaded pictures, as they are', () => {
    for (const url of [
      'https://example.com/cover.jpg',
      'https://cdn.cloudflare.steamstatic.com/steam/apps/367520/library_600x900.jpg',
      'blob:http://localhost:5173/abc',
      '',
    ]) {
      expect(shelfCoverUrl(url)).toBe(url)
    }
  })
})
