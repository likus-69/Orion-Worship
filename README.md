# Orion Worship

Orion Worship is a church presentation application for managing worship
services, scripture passages, song lyrics, sermon notes, and live presentation
output from a single interface. It installs as a **Progressive Web App** and
runs **fully offline** — songs, service plans, and media are stored on-device
in the Origin Private File System (OPFS), and the entire app shell is
precached by a service worker.

Built with React 19, TypeScript, Vite, and TanStack Router / TanStack Start,
the app is designed to help teams run a service smoothly from a central
workspace with slide navigation, media selection, and live display controls.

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
  persisted to OPFS and merged with the seed catalogue at runtime.
- **Playlists** — predefined song sets for common service types (Sunday
  morning, youth night, communion, Christmas Eve).
- **Scripture, lyrics, and sermon content** — first-class slide kinds
  (`title`, `lyrics`, `scripture`, `sermon`, `blank`) with attribution
  support (e.g. verse references, hymn authorship).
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
  that can be opened in a second window for a projector or stage monitor.
- **Cross-tab sync** — open the workspace and the present window on the same
  machine; slide changes and black out propagate instantly.
- **Offline-first PWA** — installable, runs with zero connectivity, fonts
  bundled locally via `@fontsource`.
- **Modern UI** — Tailwind CSS 4 with reusable shadcn-style Radix UI
  components.

## Tech Stack

- **React 19** + **TypeScript 5**
- **Vite 8** with `@lovable.dev/vite-tanstack-config`
- **TanStack Router** / **TanStack Start** (Nitro server runtime)
- **TanStack Query** for server state
- **Tailwind CSS 4** + **Radix UI** primitives (shadcn-style)
- **react-hook-form** + **zod** for forms and validation
- **recharts**, **embla-carousel**, **cmdk**, **vaul**, **sonner**,
  **lucide-react**
- **vite-plugin-pwa** for manifest generation + a hand-rolled service worker
  (`public/sw.js`) for offline caching
- **OPFS** (`navigator.storage.getDirectory`) for on-device persistence,
  with a `localStorage` fallback for older browsers
- **ESLint** + **Prettier**
- **Vitest** (unit) + **Playwright** (smoke) for tests

## Architecture

The app is built around a single presentation workspace at `/`. The
workspace composes three panels (`LeftPanel`, `CenterPanel`, `OutputPanel`)
plus a `Toolbar` and a conditional `PresentOverlay`.

State flows through three OPFS-backed hooks, each implemented with
`useSyncExternalStore` so mutations are visible instantly across every
component instance and across browser tabs:

| Hook              | Storage key    | Backing data                         |
| ----------------- | -------------- | ------------------------------------ |
| `useServicePlan`  | `service-plan` | The current service's ordered items  |
| `useSongLibrary`  | `user-songs`   | User-authored songs (seed + user)    |
| `useMediaLibrary` | `user-media`   | User-added media items (seed + user) |

All three persist to OPFS via `src/lib/opfs-storage.ts`, which falls back to
`localStorage` when OPFS is unavailable (older browsers, private browsing).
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
│   ├── icons/              # PWA icons (192, 512, maskable 512)
│   └── sw.js               # Hand-rolled service worker (stale-while-revalidate)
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
│   │   ├── use-media-library.ts   # OPFS-backed external store
│   │   ├── use-service-plan.ts    # OPFS-backed external store
│   │   ├── use-song-library.ts    # OPFS-backed external store
│   │   └── use-mobile.tsx
│   ├── lib/
│   │   ├── opfs-storage.ts        # OPFS + localStorage fallback
│   │   ├── service-data.ts        # Seed service items, media, playlists
│   │   ├── service-tab.ts         # ServiceItem / Slide / MediaItem types
│   │   ├── song-library.ts        # Song catalogue + songsToSlides + search
│   │   ├── error-capture.ts       # SSR error capture for h3-swallowed throws
│   │   ├── error-page.ts          # Static 500 HTML fallback
│   │   ├── lovable-error-reporting.ts
│   │   └── utils.ts               # cn() class merge helper
│   ├── routes/
│   │   ├── __root.tsx             # Root layout, SW registration, fonts, Toaster
│   │   ├── index.tsx              # Main workspace
│   │   ├── present.tsx            # Standalone presentation route
│   │   ├── library.songs.tsx      # Song library page
│   │   ├── library.scripture.tsx  # Scripture library page
│   │   └── services.$id.tsx       # Per-service-item detail
│   ├── ui/                # shadcn-style Radix primitives (button, dialog, …)
│   ├── router.tsx         # createRouter() with QueryClient context
│   ├── routeTree.gen.ts   # Auto-generated by @tanstack/router-plugin
│   ├── server.ts          # Nitro server entry + SSR error normalization
│   ├── start.ts           # TanStack Start instance + CSRF middleware
│   └── styles.css
├── components.json        # shadcn component config
├── eslint.config.js
├── prettier config (.prettierrc, .prettierignore)
├── tsconfig.json
├── vite.config.ts         # VitePWA manifest + workbox config
├── project.json
├── package.json
├── bun.lock
└── README.md
```

## Persistence & Offline

Orion Worship is designed to run on a Sunday morning with no internet.

- **App shell**: every built file and the main pages are precached by
  `public/sw.js` on the first visit. `bun run build` fills in the file list
  (`scripts/inject-precache.mjs`). A new version takes over once all app
  windows are closed.
- **Fonts**: bundled locally via `@fontsource/inter` and
  `@fontsource/fraunces` so no Google Fonts request is needed at runtime.
- **Backgrounds**: SVG files in `public/backgrounds/` are precached.
- **User data** (songs, service plans, media): stored as real JSON files in
  the **Origin Private File System** at `orion-worship/*.json`. OPFS gives
  ~1 GB quota (vs ~5 MB for localStorage) and survives cache clears. When
  OPFS is unavailable, the app transparently falls back to `localStorage`.
- **PWA manifest**: generated by `vite-plugin-pwa` in `vite.config.ts`
  (name, icons, theme color, `display: standalone`, `orientation:
landscape`).

> **Note on the service worker setup:** the project ships both a hand-rolled
> `public/sw.js` _and_ a `vite-plugin-pwa` config with Workbox options. In
> the production build, `public/sw.js` is copied to the dist root and is
> what `__root.tsx` registers via `navigator.serviceWorker.register("/sw.js")`.
> The VitePWA config is currently used primarily for manifest generation;
> its Workbox `globPatterns` / `runtimeCaching` options apply to the
> generated SW, which is shadowed by the hand-rolled one. Consolidating
> these (e.g. switching to `injectManifest` mode) is on the roadmap.

## Getting Started

### Prerequisites

- Node.js 18+ (Node 22+ recommended)
- Bun (preferred) or npm

### Install dependencies

Using Bun:

```bash
bun install
```

Using npm:

```bash
npm install
```

### Run the app locally

```bash
bun run dev
```

or

```bash
npm run dev
```

Then open the local development URL shown in the terminal.

> The service worker is **disabled in dev** (`devOptions.enabled: false` and
> `__root.tsx` skips registration when `import.meta.env.DEV`) so HMR works
> normally. It activates in `bun run build` + `bun run preview`.

## Available Scripts

```bash
bun run dev          # Start the Vite dev server
bun run build        # Production build (PWA + SW enabled)
bun run build:dev    # Build in development mode
bun run preview      # Preview the production build locally
bun run lint         # ESLint
bun run format       # Prettier --write .
bun run test         # Vitest unit tests (watch)
bun run test:run     # Vitest unit tests (single run)
bun run test:e2e     # Playwright smoke tests (needs `bun run dev` running)
```

## Production Build

```bash
bun run build
```

or

```bash
npm run build
```

The build outputs to `dist/` with the precached app shell, generated
`manifest.webmanifest`, and the service worker. Serve it with any static
host (or `bun run preview` for a local check).

## Usage

The application is built around a single presentation workspace:

- Select a service item from the **left panel** (or add a song from the
  Library dialog).
- Navigate slides in the **center panel**.
- Preview or present the output on the **right panel**.
- Click **Present** to enter the full-screen overlay, or open `/present` in
  a second browser window to drive a projector / stage monitor on a second
  display.
- Use **Reset** to restore the default service plan (user songs remain in
  the library).

This makes it suitable for church services where worship leaders and
presenters need to coordinate song lyrics, scripture, and sermon content
live.

## Status

Implemented and working:

- Three-panel workspace with live preview
- OPFS-backed persistence for service plan, song library, and media library
- Cross-tab sync
- Full PWA with offline app shell
- Song Library with structured sections, search, and add/edit/delete
- Presentation overlay (in-app and as a standalone `/present` route)

On the roadmap:

- Consolidate `public/sw.js` and `vite-plugin-pwa` Workbox config (see note
  above).
- Per-service save/load (multiple named services, not just the current plan).
- Scripture library import (paste a passage reference and auto-split into
  slides).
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
