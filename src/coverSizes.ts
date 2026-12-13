// Covers from title search are often huge (a TVmaze poster can be 2000×3000
// pixels) but shelves show them at about 140×210, and a browser holds every
// picture at full size, which made long shelves lag. Each site offers smaller
// copies at predictable addresses, so shelves ask for those; the item's
// pop-up still shows the full-size cover. Nothing saved is changed.

/** Each site's full-size cover address, and how to ask for a shelf-sized copy instead. */
const SMALLER: { pattern: RegExp; replacement: string }[] = [
  // TVmaze: 2000×3000 originals; medium_portrait is 210×295.
  {
    pattern: /(static\.tvmaze\.com\/uploads\/images)\/original_untouched\//,
    replacement: '$1/medium_portrait/',
  },
  // AniList: "extraLarge" covers live under /large/; /medium/ is about 230 wide.
  {
    pattern: /(anilistcdn\/media\/(?:anime|manga)\/cover)\/large\//,
    replacement: '$1/medium/',
  },
  // Kitsu: large posters are 550 wide; small is 284.
  {
    pattern: /(kitsu\.(?:io|app)\/(?:anime|manga)\/poster_images\/\d+)\/large\./,
    replacement: '$1/small.',
  },
  // RAWG: full artwork, often 1920 wide or more; it can resize on request.
  {
    pattern: /(media\.rawg\.io\/media)\/(?!resize\/|crop\/)/,
    replacement: '$1/resize/420/-/',
  },
  // Open Library: L is large, M is medium.
  { pattern: /(covers\.openlibrary\.org\/b\/id\/\d+)-L\.jpg/, replacement: '$1-M.jpg' },
]

/** A cover address sized for a shelf; addresses from other places are left as they are. */
export function shelfCoverUrl(url: string): string {
  for (const { pattern, replacement } of SMALLER) {
    if (pattern.test(url)) return url.replace(pattern, replacement)
  }
  return url
}
