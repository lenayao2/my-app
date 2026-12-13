# My Library

## Project

- **Vision:** A personal digital library for everything I follow across art, animation, and games: shows, anime, books, webcomics, manga, games, artists, art books, references, indie projects, and tutorials. Sections (areas) hold shelves (subtopics) that hold items shown as covers, each with a status (to read/watch or done) and links. Everything can be added, deleted, and reorganized. It replaces a scattered master Google Doc, Goodreads, social follows, YouTube playlists, and bookmarks.
- **Platform:** Web app (React + TypeScript + Vite), laptop first. The walk-in 3D hall uses three.js through `@react-three/fiber`.
- **Data:** Saved in the browser: the library in localStorage, image files (references, own covers) in IndexedDB. Backup and restore to a file is the safety net.
- **Outside services:** AniList and Open Library (no key), TVmaze, Steam, RAWG and Google Books. RAWG and Google Books keys live in `.env.local` (git-ignored); see `README.md`.
- **Hosting:** Live at https://my-app-orcin-ten-56.vercel.app on Vercel, which redeploys every push to `main` of the private GitHub repo `lenayao2/my-app`. The hosted site has no API keys: anything named `VITE_` is readable in the built page, so keys stay in local `.env.local` only. Vercel's build type-checks test files too, so run `npm run build` before pushing.

See `PLAN.md` for what is done, what is next, and why things are the way they are.

## Commands

```bash
npm install
npm run dev      # http://localhost:5173
npm test         # Vitest + Testing Library
npm run lint     # oxlint
npm run build    # type-check and build to dist/
```

Node may live in the project's `.tools/node` folder (git-ignored); if `npm` isn't found, run `export PATH="$PWD/.tools/node/bin:$PATH"` first. The dev server stops when the Claude session restarts; restart it with `npm run dev`.

## Keeping PLAN.md

`PLAN.md` is the project's running plan and history, and Claude keeps it. Read it at the start of every session. Update it whenever something below changes, and always before committing at the end of a session, so a reader who never saw the conversation can follow the project from it.

- **The app:** what it does, who it is for, and why I want it.
- **Done:** features that work, newest last, one line each.
- **Next:** what I want to build next, in order.
- **Decisions:** each significant choice with the reason and the alternatives considered. Record my reasoning in my terms, not only yours.
- **Problems:** bugs or obstacles that took real effort, what caused them, and how they were resolved.

Keep entries short and dated. Do not invent progress or reasons I did not give; if a reason is unclear, ask.

## Working Together

- **Style:** Claude writes the code and explains what it is doing and why as it goes.
- **Before each update:** suggest what done looks like and ask whether to proceed before building; I adjust it if needed.
- **Testing:** use automated tests, red-green (write the test, watch it fail, build, watch it pass), for every new update until I say otherwise.
- **Finishing:** check what you can yourself, then name one quick thing for me to try in the running app. A feature isn't done in `PLAN.md` or a commit message until I've tried it, unless I say to skip it.
- **When something is wrong:** ask what I saw (what I did, what I expected, what happened) before chasing my guess at the cause.
- **Explain why** when you think one of my suggestions is a good idea, when you make a suggestion of your own, and when you correct me. Otherwise leave explaining to me; I'll ask.
- **Ask me questions** to clarify what I want for the app, why I suggested something, and what I think of a change.
- **Say when you made a choice I didn't ask for**, in a sentence, so I can overrule it.
- **Secrets:** never ask me to paste an API key into the chat. Have me enter it in a Terminal tab with hidden input (`read -s`) that writes it to `.env.local`.

## Committing and Pushing

- Commit when something works (builds, tests pass, I've tried it), then push so GitHub has the latest working version.
- At the end of a session, update `PLAN.md`, commit, and push, even if something is unfinished; say what is unfinished in the commit message and under **Next**. Check that `git status` says the branch is up to date with `origin`.
- Never force-push, rewrite history, or delete branches, and never commit secrets (`.env.local`, keys, tokens) or build output.
- Before each commit, briefly summarize what changed and why.

## Code Quality

- Follow standard TypeScript/React style, remove trailing whitespace, keep imports organized.
- Treat compiler and linter warnings as bugs; fix the cause rather than suppressing them.
- Use descriptive names (`fetchRecipes()`, not `getData()`; `ItemDetail`, not `Screen2`).
- Remove unused imports, commented-out code, and `TODO`s that won't get done.
- Small commits, one logical change each, with messages that explain why.
- Extract a helper when five or more lines repeat; don't over-abstract.
- One feature at a time, end to end. If the build breaks or the app crashes, stop and fix it first.

## Testing

- Tests focus on what I'd notice: adding, filters, sorting, saving surviving a refresh, saved-data upgrades, backups.
- When fixing a bug, add a test that would have caught it.
- Run `npm test`, `npm run lint`, and `npm run build` before committing (the end-of-session save is the exception).
- No fake tests: every test checks real app behavior.

## Usability

- Handle every state: loading, empty, populated, and error.
- Every action gives visible feedback; errors say what went wrong and what to try.
- Keep patterns consistent across the app, text readable, and controls easy to hit.

## Security

- No secrets in source code; keys go in `.env.local`.
- Validate input: non-empty strings, numbers in range, well-formed URLs.
- HTTPS only for network requests.
- Don't log personal data or keys.
