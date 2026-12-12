# Antenna — Agent Guide

Concise operational reference for AI coding agents working in the **Antenna** repository.

For deeper architectural details and decision records, see:
- [Architecture Overview](docs/architecture/overview.md)
- [Module Boundaries](docs/architecture/module-boundaries.md)
- [Dependencies & Integrations](docs/architecture/dependencies.md)
- [Refactoring Assessment](docs/refactoring/assessment.md) · [Target Architecture](docs/refactoring/target-architecture.md) · [Roadmap](docs/refactoring/roadmap.md)

---

## Project Summary

Antenna is a full-stack web application for discovering, filtering, and streaming live radio stations from a bundled read-only SQLite catalog (`node:sqlite`), with a minimalist monochrome UI (light/dark), URL-driven SSR discovery, station profile pages, local favorites, and a public cursor-paginated REST API (`GET /api/radio/stations`).

## Tech Stack

| Layer | Technology (exact versions in `package.json`) |
|---|---|
| Framework | TanStack Start `1.170.1` + TanStack Router `1.171.0` (React `19.3.1` SSR, file-based routing) |
| Bundler / Runtime | Vite `8.4.1` + Nitro `3.0.261103-rc` (dual preset: `node-server` for Docker & `netlify` for Netlify) |
| Catalog Storage | Embedded read-only SQLite (`src/server/data/stations.sqlite`) via Drizzle ORM `1.0.0-rc.6` (`drizzle-orm/node-sqlite`) over Node.js 24 built-in `node:sqlite` (`DatabaseSync`) |
| AI extraction | Vercel AI SDK (`ai` + `@ai-sdk/*` providers) with `zod`, server-only, enabled by `AI_MODEL` |
| Styling | Tailwind CSS `4.3.5` (`@tailwindcss/vite`) + CSS variables in `src/styles.css` |
| Testing & Quality | Vitest `5.1.2` (`vitest.config.ts`), Biome `2.6.10` (`biome.json`), Knip `6.52.0`, TypeScript `7.0.2` |
| Package Manager / Node | `pnpm@10.33.0` (`packageManager` + `save-exact=true`), Node.js `24+` |

---

## Repository Map

- `src/routes/__root.tsx` — Root route (`RootDocument` shell, `DEFAULT_META`, `styles.css?url`, favicon/manifest links, `NotFound`).
- `src/routes/index.tsx` — Station explorer (`/`). Uses `validateSearch` (`{ q?, country?, tag?, favorites? }`) and parallel SSR route `loader`.
- `src/routes/stations/$slug.tsx` — Station profile page (`/stations/$slug`, human-readable unique slug) with related playable stations and OG metadata. Legacy `/stations/<id>` URLs 301-redirect to the slug URL. Link with `params={{ slug: station.slug }}` and share via `buildStationShareUrl(station)`.
- `src/routes/about.tsx` — About page (`/about`). Uses SSR route `loader` (`fetchAboutData`) + `Cache-Control` headers.
- `src/routes/countries/index.tsx` — Countries directory (`/countries`).
- `src/routes/countries/$code.tsx` — Programmatic country page (`/countries/br`). Countries below `MIN_INDEXABLE_COUNTRY_STATIONS` are `noindex` and left out of the sitemap.
- `src/routes/sitemap*[.]xml.ts` — Sitemap index plus pages, countries, and chunked station sitemaps (`src/server/handlers/sitemap.server.ts`).
- `src/routes/globe.tsx` — Interactive radio globe (`/globe`).
- `src/routes/api/radio/` — Thin REST adapters (`stations.ts`, `random.ts`, `now-playing.ts`) delegating to `src/server/handlers/*.server.ts`.
- `src/domain/` — Pure isomorphic domain modules (`station.ts`, `slug.ts`, `pagination.ts`, `now-playing.ts`, `geo.ts`, `daily-discovery.ts`): `Station` DTO, sort/order/text validators, `toSafeHttpUrl`, pagination limits (`20`/`32`/`100`), `InvalidCursorError`, strict base64 cursor helpers, ICY metadata parsing, globe geo data, and the UTC-based daily station pick.
- `src/functions/` — Client-importable TanStack Start `createServerFn` RPC handlers (`stations.functions.ts`, `about.functions.ts`) with runtime input validation. (No `Cache-Control` here — those headers would leak onto SSR HTML when loaders call these RPCs; cache at REST/`headers()` instead.)
- `src/server/schema.server.ts` — Declarative Drizzle SQLite schema (`radioStation` table — tags stored as a JSON array in `tags` and filtered via `json_each`, unique `slug` column — plus secondary indexes matching `stations.sqlite`). **Server-only.**
- `src/server/db.server.ts` — Lazy read-only Drizzle (`drizzle-orm/node-sqlite`) + `node:sqlite` (`DatabaseSync`) singleton (`getDb()`, `DrizzleDb`, `resolveDbPath()`, `setDbForTesting()`, `closeDb()`) with optional `STATIONS_DB_PATH` override and multi-environment path resolution. **Server-only.**
- `src/server/data/stations.sqlite` — Committed, vacuumed read-only SQLite station catalog (copied into Nitro's server output dir via `vite.config.ts` `compiled` hook). **Server-only.**
- `src/server/ai-model.server.ts` — Resolves `AI_MODEL=<provider>:<model-id>` and the provider's web search tool (`AI_WEB_SEARCH=false` turns it off); the only module that knows about AI providers. **Server-only.**
- `src/server/safe-fetch.server.ts` + `public-address.server.ts` + `station-sources.server.ts` — Guarded fetching of user-supplied links (no private addresses) and their digest for extraction. Any new fetch of a user-supplied URL goes through `safeFetch`. **Server-only.**
- `src/server/services/station-extraction.server.ts` — Fills the station submission form from pasted content; keeps only URLs present in the source material (`src/domain/station-extraction.ts`). **Server-only.**
- `src/server/request-geo.server.ts` + `src/server/icy.server.ts` — Server-only request geolocation header parsing and Icecast/Shoutcast ICY metadata probing. **Server-only.**
- `src/server/repositories/stations.server.ts` — All Drizzle SQLite queries (`countStations`, `getStationById`, `getDailyStation`, `getRelatedStations`, `listCountries`, `rowid`-sampled `getRandomStations` / `getRandomStation`, keyset-paginated `getStationsPaginated`, enforcing `deleted_at IS NULL`). **Sole importer of `src/server/db.server.ts`.**
- `drizzle/` — Drizzle Kit migrations. `<timestamp>_baseline/` is an intentionally empty (no-op) migration whose `snapshot.json` records the existing catalog schema; never replace it with `CREATE TABLE` DDL. Run `pnpm db:migrate` only with `STATIONS_DB_PATH` pointing at a catalog copy.
- `drizzle.config.ts` — Drizzle Kit CLI configuration targeting SQLite (`src/server/schema.server.ts`, `tablesFilter` restricting introspection to `radio_station`, `STATIONS_DB_PATH` or `src/server/data/stations.sqlite`).
- `src/server/services/` — Server-only business logic (`stations.server.ts`, `now-playing.server.ts`) and error sanitization shared by UI RPCs and REST API. **Server-only.**
- `src/server/handlers/` — HTTP handlers (`stations.server.ts`, `now-playing.server.ts`) for `/api/radio/*` (`q`, `cursor`, `before`, `pageSize`, `sortBy`, `order`, `country`, `language`, `tag`, `Cache-Control`, CORS). **Server-only.**
- `src/hooks/` — App-wide cross-cutting hooks (`useCountries.ts`, `useUserCountry.ts`).
- `src/lib/` — Shared non-domain utilities (`persisted-store.ts`).
- `src/features/stations/` — Discovery UI (`CountriesDirectory`, `PopularGenres`, `DailyDiscoveryBanner`, `StationGrid`, `StationCard`, `StationAvatar`, `StationProfile`), the station list paged views load through (`station-list.ts`, `useStationList.ts`), the Home browse view and its URL rules (`browse-view.ts`), `useShareStation.ts`, and `useDailyDiscovery.ts`.
- `src/features/favorites/` & `src/features/history/` — Browser `localStorage`-persisted station stores (`storage.ts`, `store.ts`, `useFavorites.ts` / `useHistory.ts`).
- `src/features/globe/` — Interactive globe UI (`components/`), canvas renderer (`renderer.ts`), URL search parser (`search.ts`), and world topology loader (`topology.ts`).
- `src/features/player/` — Audio player (`PlayerContext.tsx`, `stream-status-store.ts`, `playback-session.ts` (per-tab `sessionStorage` record that restores/resumes the station after a reload), `playback-trail.ts` (per-tab list of played stations that Previous steps back through; Next follows the queue), `hooks/`, `components/`). Cards start playback via `playOrPause`; `setCurrentStation` is silent (e.g. home preselect).
- `src/features/pwa/` — Service worker registration (`register-service-worker.ts`) and install prompt hook (`useInstallPrompt.ts`).
- `src/features/about/components/` — About page sections (`AboutHero`, `StationCountCard`, `AboutBio`, `BuyMeCoffeeCard`, `ConnectSection`, `InspirationSection`, `ApiDocs`, `AboutFooter`).
- `src/components/layout/` — App shell (`RootDocument` with DEV-gated Devtools, router-backed `Header`, collapsible `Sidebar` + `SidebarContext`).
- `src/components/ui/` — Reusable presentational primitives (`BrandIcons`, `CountryBadge`, `ExternalCard`, `NotFound`).
- `src/config/` — Static links and SEO metadata (`links.ts`, `meta.ts`).
- `src/routeTree.gen.ts` — Auto-generated by TanStack Router plugin. **Never hand-edit.**

---

## Essential Commands

Always use `pnpm` / `pnpm exec` (never `npm` or `npx`).

```bash
# Development
pnpm install --frozen-lockfile       # Install dependencies
pnpm dev                             # Vite dev server on http://localhost:3000 (uses bundled stations.sqlite)

# Database Tooling (Drizzle Kit — offline / local inspection & migrations)
pnpm db:studio                       # Open Drizzle Studio against STATIONS_DB_PATH or stations.sqlite
pnpm db:generate                     # Generate SQL migrations into ./drizzle from src/server/schema.server.ts
pnpm db:migrate                      # Apply generated migrations against STATIONS_DB_PATH or stations.sqlite
pnpm db:backfill-slugs               # Fill empty radio_station.slug values + unique index (run after db:migrate, on a copy)

# Verification (CI gates)
pnpm typecheck                       # TypeScript strict type-check (`tsc --noEmit`)
pnpm lint                            # Biome lint & format check (`biome check`)
pnpm format                          # Auto-format & safe lint fixes (`biome check --write`)
pnpm test                            # Vitest unit, SQLite repository & jsdom suite (`vitest.config.ts`)
pnpm knip                            # Unused files/deps/exports check
pnpm build                           # Production build (.output/ via Nitro node-server)
NITRO_PRESET=netlify pnpm build      # Verify Netlify serverless target build
```

---

## Conventions & Guardrails

1. **Path aliases & naming conventions**:
   - Always use `@/*` (`src/*`) for imports inside `src/`. Never add relative cross-directory imports inside `src/`.
   - Use `PascalCase.tsx` (named exports) for components/contexts, `useCamelCase.ts` for hooks, `kebab-case.ts` for non-component modules, `*.functions.ts` for TanStack Start `createServerFn` RPCs (`src/functions/`), and `*.server.ts` for strictly server-only modules (`src/server/`).
2. **Strict server-only boundary**:
   - Only `src/server/repositories/*` may import `src/server/db.server.ts`.
   - Every module in `src/server/` uses the `*.server.ts` suffix so TanStack Start's built-in Import Protection (`**/*.server.*`) rejects client-bundle imports at dev/build time. Expose server data to the client strictly through `src/functions/*.functions.ts` (`createServerFn`) or route `server.handlers`.
   - Keep `src/domain/*` pure isomorphic TypeScript (zero React, TanStack, or `node:*` runtime imports).
3. **Read-only SQLite runtime**: `src/server/db.server.ts` always opens `stations.sqlite` with `{ readOnly: true }`. Never write to `stations.sqlite` at runtime or introduce `-wal`/`-shm` sidecar files.
4. **Validate all server inputs & external URLs**: Never use identity `.validator((data) => data)` functions; validate bounds and sanitize errors before returning to clients. Pass external `homepageUrl` links through `toSafeHttpUrl()`.
5. **Preserve public API contract**: `GET /api/radio/stations` returns `pagination.prevPage` (using `before`) and supports `q` search. Keep handler tests (`src/server/handlers/stations.server.test.ts`), `ApiDocs.tsx`, and `README.md` in sync.
6. **Dual production targets**: Both Docker (`node-server`) and Netlify (`netlify`) are active targets — ensure `vite.config.ts` copies `stations.sqlite` into Nitro's `serverDir`, keep the Netlify zipped function package well below 50 MB, and verify both Nitro builds after runtime upgrades.
7. **Do not edit generated files**: `src/routeTree.gen.ts` is a generated artifact.
8. **Commits & Releases**: Use Conventional Commits (`feat:`, `fix:`, `chore:`, `refactor:`, `docs:`, `test:`). Merging to `main` triggers Release Please after CI passes.
