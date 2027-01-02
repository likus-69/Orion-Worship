# Orion Worship

Orion Worship is a church presentation application for managing worship
services, scripture passages, song lyrics, sermon notes, and live presentation
output from a single interface. It is a **desktop app for Windows** that runs
entirely on the computer, with no internet needed: songs, service plans, and
media are saved on-device, and the projector output opens full screen on the
second display.

Built with Electron, React 19, TypeScript, Vite, and TanStack Router, the app
is designed to help teams run a service smoothly from a central workspace with
slide navigation, media selection, and live display controls.

## Features

- **Worship service workspace** — three-panel layout: service items on the
  left, slide navigation in the center, live preview/output on the right.
- **Editable service plan** — reorder or remove items, with undo. Adding a song
  leaves the screen alone until you click a slide.
- **Slide-based presentation workflow** — flatten a service plan into a
  navigable slide list with next/prev, keyboard shortcuts, and a live
  position indicator.
- **Song Library** — a curated catalogue of worship songs structured into
  labeled sections (verse, chorus, bridge, tag, intro, instrumental, outro).
  Includes fuzzy search by title, author, or lyrics, and one-click conversion
  of a song into presentation slides.
- **User-authored songs** — add, edit, and delete your own songs; they are
  saved on this computer and merged with the seed catalogue at runtime.
- **Playlists** — predefined song sets for common service types (Sunday
  morning, youth night, communion, Christmas Eve).
- **Scripture, lyrics, and sermon content** — first-class slide kinds
  (`title`, `lyrics`, `scripture`, `sermon`, `blank`) with attribution
  support (e.g. verse references, hymn authorship).
- **Bible** — the toolbar's Scripture button opens a full Bible that works
  offline: type a reference ("jn 3:16-18", "Ps 23", "1 cor 13:4-7") or pick a
  book, chapter and verses, choose a version, and add it to the service as
  slides. Bundled versions (all public domain): KJV, BSB, NHEB, ASV. The texts
  come from the scrollmapper/bible_databases collection via
  `scripts/build-bibles.mjs` and live in `public/bibles/`. The KJV is public
  domain everywhere except the UK, where the Crown holds a letters patent.
- **Media selection** — pick a background (stage wash, golden hour, deep
  indigo, linen paper, etc., bundled as SVG) and it is drawn behind every slide
  in the workspace, the full-screen overlay and the `/present` window. Click it
  again to go back to each slide's own look. Text turns dark or light to stay
  readable, and a background you add with a gradient like
  `from-[#ff8800] to-[#880000]` works too.
- **Live output panel** — a right-panel preview of the current and next
  slide with a LIVE / STANDBY indicator.
- **Presentation overlay** — full-screen display mode with arrow-key/space
  navigation and Esc to exit. It goes full screen when it opens. Also available as a standalone `/present` route
  that opens in its own window for a projector or stage monitor.
- **Cross-tab sync** — open the workspace and the present window on the same
  machine; slide changes and black out propagate instantly.
- **Works offline** — a desktop app with fonts bundled locally via `@fontsource`.
- **Modern UI** — Tailwind CSS 4 with reusable shadcn-style Radix UI
  components.

## Tech Stack

- **React 19** + **TypeScript 5**
- **Electron** desktop shell (`electron/main.cjs`), installer built with **electron-builder**
- **Vite 8** (plain browser build, no server)
- **TanStack Router** (file-based routes)
- **TanStack Query** for server state
- **Tailwind CSS 4** + **Radix UI** primitives (shadcn-style)
- **react-hook-form** + **zod** for forms and validation
- **recharts**, **embla-carousel**, **cmdk**, **vaul**, **sonner**,
  **lucide-react**
- Plain `.json` files on disk for persistence (via the Electron shell); in a
  development browser, OPFS with a `localStorage` fallback
- **ESLint** + **Prettier**
- **Vitest** (unit) + **Playwright** (smoke) for tests

## Architecture

The app is built around a single presentation workspace at `/`. The
workspace composes three panels (`LeftPanel`, `CenterPanel`, `OutputPanel`)
plus a `Toolbar` and a conditional `PresentOverlay`.

State flows through three file-backed hooks, each implemented with
`useSyncExternalStore` so mutations are visible instantly across every
component instance and across browser tabs:

| Hook              | Storage key    | Backing data                         |
| ----------------- | -------------- | ------------------------------------ |
| `useServicePlan`  | `service-plan` | The current service's ordered items  |
| `useSongLibrary`  | `user-songs`   | User-authored songs (seed + user)    |
| `useMediaLibrary` | `user-media`   | User-added media items (seed + user) |

All three persist through `src/lib/opfs-storage.ts`: to files in the desktop
app, or to OPFS (then `localStorage`) when running in a browser.
Windows share changes over a `BroadcastChannel`, falling back to the
`storage` event in browsers without it.

The Song Library (`src/lib/song-library.ts`) is the source of truth for song
metadata: it exposes `songToServiceItem(song)` and `songsToSlides(song)` so a
song can be dropped into a service plan and rendered through the existing
slide pipeline.

### Routes

| Route                | Purpose                                                    |
| -------------------- | ---------------------------------------------------------- |
| `/`                  | Main presentation workspace (three-panel layout)           |
| `/present`           | Standalone full-screen presentation (open in a 2nd window) |
| `/library/songs`     | Song library browser (full-page alternative to the dialog) |
| `/library/scripture` | Scripture passage browser                                  |
| `/services/$id`      | Per-service-item detail view (slides, attribution, media)  |

## Project Structure

```text
.
├── public/
│   ├── backgrounds/        # SVG slide backgrounds (stage wash, golden hour, …)
│   ├── fonts/              # Self-hosted Inter woff2 (offline)
│   ├── icons/              # App icons (192, 512, maskable 512)
├── src/
│   ├── components/         # App-specific components (flat — no `church/` subdir)
│   │   ├── centerpanel.tsx
│   │   ├── leftpanel.tsx
│   │   ├── outputpanel.tsx
│   │   ├── presentoverlay.tsx
│   │   ├── slideview.tsx
│   │   ├── toolbar.tsx
│   │   ├── SongEditorDialog.tsx
│   │   └── SongLibraryDialog.tsx
│   ├── hooks/
│   │   ├── use-media-library.ts   # File-backed external store
│   │   ├── use-service-plan.ts    # File-backed external store
│   │   ├── use-song-library.ts    # File-backed external store
│   │   └── use-mobile.tsx
│   ├── lib/
│   │   ├── opfs-storage.ts        # Data files (desktop) / OPFS + localStorage (browser)
│   │   ├── service-data.ts        # Seed service items, media, playlists
│   │   ├── service-tab.ts         # ServiceItem / Slide / MediaItem types
│   │   ├── song-library.ts        # Song catalogue + songsToSlides + search
│   │   └── utils.ts               # cn() class merge helper
│   ├── routes/
│   │   ├── __root.tsx             # Root layout, fonts, Toaster
│   │   ├── index.tsx              # Main workspace
│   │   ├── present.tsx            # Standalone presentation route
│   │   ├── library.songs.tsx      # Song library page
│   │   ├── library.scripture.tsx  # Scripture library page
│   │   └── services.$id.tsx       # Per-service-item detail
│   ├── ui/                # shadcn-style Radix primitives (button, dialog, …)
│   ├── main.tsx           # Browser entry
│   ├── router.tsx         # createRouter() with QueryClient context
│   ├── routeTree.gen.ts   # Auto-generated by @tanstack/router-plugin
│   └── styles.css
├── components.json        # shadcn component config
├── eslint.config.js
├── prettier config (.prettierrc, .prettierignore)
├── tsconfig.json
├── vite.config.ts         # Vite + router + Tailwind plugins
├── index.html
├── electron/
│   ├── main.cjs           # Desktop shell: windows, projector screen, data IPC
│   ├── preload.cjs        # The few things the app page may ask the shell to do
│   └── data.cjs           # Data files and backups on disk (no Electron imports)
├── package.json
├── bun.lock
└── README.md
```

## Persistence & Offline

Orion Worship is designed to run on a Sunday morning with no internet.

- **App files**: the app is bundled into the installer and opens from the
  computer. Nothing is downloaded at run time.
- **Fonts**: bundled locally via `@fontsource/inter` and `@fontsource/fraunces`.
- **User data** (songs, service plans, media): saved as plain `.json` files in
  `Documents\Orion Worship\data`, so they are easy to find, copy and back up.
  Files are written safely (a crash never leaves half a file), a damaged file
  is kept aside instead of being overwritten, and a file that can't be read
  is never overwritten. Data from earlier versions that was kept in the app's
  browser storage is moved into files automatically the first time.
- **Backups**: the **Data** button in the toolbar can save everything to one
  backup file and restore it later (also the way to move to another computer).
  The app also keeps one automatic copy a day (last 7) and a copy before every
  restore, in `Documents\Orion Worship\backups`.

## Getting Started

### Install the app (Windows)

Download `Orion-Worship-Setup-<version>.exe` from the repository's
**Releases** page (or from the **Actions** tab, under a build's artifacts) and
run it.

### Run from source

You need [Bun](https://bun.sh) (or Node.js 22+ with npm).

```bash
bun install
bun run start       # builds the app and opens it in Electron
```

While developing, `bun run dev` serves the app in a normal browser at
`http://localhost:8080` with hot reload (the projector window is a browser tab
there; the second-screen placement only happens in Electron).

### Build the Windows installer

```bash
bun run dist        # writes release/Orion-Worship-Setup-<version>.exe
```

The **Desktop build** workflow does this on GitHub for every push to `main`
and for every `v*` tag (tags also publish a GitHub Release).

## Available Scripts

```bash
bun run dev          # Vite dev server, in a browser (development only)
bun run build        # Build the app into dist/
bun run start        # Build, then open the desktop app
bun run electron     # Open the desktop app from the existing dist/
bun run dist         # Build the Windows installer into release/
bun run lint         # ESLint
bun run format       # Prettier --write .
bun run test         # Vitest unit tests (watch)
bun run test:run     # Vitest unit tests (single run)
bun run test:e2e     # Playwright smoke tests (browser + desktop app)
```

## Usage

The application is built around a single presentation workspace:

- Pick the service at the top of the **left panel** (or make a **new** one,
  **copy** last week's, rename or delete it). Each service has its own plan.
- Select a service item from the **left panel** (or add a song from the
  Library dialog).
- Navigate slides in the **center panel**.
- Preview or present the output on the **right panel**.
- Click **Present** to enter the full-screen overlay, or **Present window**
  to open the output on the projector / second display.
- Use **Reset** to restore the default service plan (user songs remain in
  the library).

This makes it suitable for church services where worship leaders and
presenters need to coordinate song lyrics, scripture, and sermon content
live.

## Status

Implemented and working:

- Three-panel workspace with live preview
- Several named services (new, copy, rename, delete, switch) with their own plans
- Service plan, song library and media saved as files in `Documents\Orion Worship`, with backup and restore
- Cross-tab sync
- Windows desktop app (Electron) with an installer built on GitHub
- Song Library with structured sections, search, and add/edit/delete
- Presentation overlay (in-app and as a standalone `/present` route)

On the roadmap:

- A slide editor, templates, CCLI on output, and video/image media.
- More Bible translations (e.g. Luganda, Swahili) once a licensed source is found.
- Stage display and phone remote control.
- Sermon notes editor with outline → slides.
- Stage monitor view (different layout from the congregation-facing output).

## License

MIT. See [LICENSE](./LICENSE).

## Contributing

Contributions are welcome. If you'd like to help improve the app, fork the
repository, make your changes, and open a pull request. Please run
`bun run lint` and `bun run test:run` before submitting.

## Repository

- GitHub: https://github.com/likus-69/Orion-Worship
