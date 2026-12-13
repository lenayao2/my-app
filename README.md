# My Library

A personal library for everything you watch, read, and play, and for the art you follow. Shows, anime, books, manga, webcomics, games, artists, art books, tutorials, and reference images sit on shelves as covers, each marked as done or still to get to. I built it for myself to replace a scattered mix of a big Google Doc, Goodreads, bookmarks, and saved posts.

![The Watch section: anime covers on a shelf with ratings and favourites, and the sidebar with its magic-circle section picker](page_screenshot.png)

## What it does

- **Sections and shelves** (Watch, Read, Games, Art) that you can add to, rename, and delete.
- **Add by title:** type a few letters and pick from suggestions with covers and a short summary, pulled from AniList, Kitsu, Open Library, Wikipedia, TVmaze, and Steam.
- **Track each item:** to watch / watched (or read, played), half-star ratings, favourites, and private notes.
- **Filter and sort** each shelf, drag covers to rearrange them, and group a series into one card.
- **Artist pages** with their links, art books, and works.
- **Reference images:** folders inside folders, tags, and find by tag or colour.
- **Search** the whole library with `/`.
- **A walk-in 3D library** where your shelves stand as books in a round, sunlit hall.
- **Back up and restore** the whole library to a file.

Everything is saved in your browser, on your own computer. Nothing is sent to a server, so use **Back up library** if you want a copy.

## Try it

Open **https://my-app-orcin-ten-56.vercel.app** in your browser. There's nothing to install or sign up for: you start with empty shelves, and your library is saved in your own browser, so nobody else sees it. It works best on a laptop or desktop screen.

## Run it from the code

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

Two optional free API keys add more pictures and summaries. Copy `.env.example` to `.env.local` and fill them in:

- `VITE_RAWG_KEY` from [RAWG](https://rawg.io/apidocs): covers for games not sold on Steam.
- `VITE_GOOGLE_BOOKS_KEY` from [Google Books](https://developers.google.com/books): summaries for books Open Library doesn't describe.

Without them, everything still works; those items just come without a picture or summary.

To run the tests, the linter, and a production build:

```bash
npm test
npm run lint
npm run build
```

## Built with

React, TypeScript, and Vite. The 3D library uses three.js through React Three Fiber. Tests use Vitest and Testing Library. Data is kept in the browser's localStorage and IndexedDB.

## How it was made

I built this app by directing [Claude Code](https://claude.com/claude-code): I decided what it should do and how it should look and feel, tried every change, and said what to fix, and Claude wrote the code. The full record of those sessions is in [`ai-logs/`](ai-logs/), cleaned of private details before publishing (see [`ai-logs/README.md`](ai-logs/README.md)).

## Credits

The background rain `public/sounds/rain.m4a` is cut from [gentle rainfall.wav](https://freesound.org/people/rasunter255/sounds/416227/) by rasunter255 on Freesound, released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

## License

[MIT](LICENSE)
