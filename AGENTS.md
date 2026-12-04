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
| Framework | TanStack Start `1.170.0` + TanStack Router `1.170.46` (React `19.3.1` SSR, file-based routing) |
| Bundler / Runtime | Vite `8.4.0` + Nitro `3.0.261103-rc` (dual preset: `node-server` for Docker & `netlify` for Netlify) |
| Catalog Storage | Embedded read-only SQLite (`src/server/data/stations.sqlite`) via Drizzle ORM `1.0.0-rc.6` (`drizzle-orm/node-sqlite`) over Node.js 24 built-in `node:sqlite` (`DatabaseSync`) |
| Styling | Tailwind CSS `4.3.5` (`@tailwindcss/vite`) + CSS variables in `src/styles.css` |
| Testing & Quality | Vitest `5.1.2` (`vitest.config.ts`), Biome `2.6.9` (`biome.json`), Knip `6.49.0`, TypeScript `7.0.2` |
| Package Manager / Node | `pnpm@10.33.0` (`packageManager` + `save-exact=true`), Node.js `24+` |

---

## Repository Map

- `src/routes/__root.tsx` — Root route (`RootDocument` shell, `DEFAULT_META`, `styles.css?url`, favicon/manifest links, `NotFound`).
- `src/routes/index.tsx` — Station explorer (`/`). Uses `validateSearch` (`{ q?, country?, tag?, favorites? }`) and parallel SSR route `loader`.
- `src/routes/stations/$stationId.tsx` — Station profile page (`/stations/$stationId`) with related playable stations and OG metadata.
- `src/routes/about.tsx` — About page (`/about`). Uses SSR route `loader` (`getAboutData`) + `Cache-Control` headers.
- `src/routes/api/radio/stations.ts` — Thin REST adapter delegating to `src/server/handlers/stations.api.ts`.
- `src/domain/station.ts` + `src/domain/pagination.ts` — Pure isomorphic `Station` DTO, sort/order/text validators, `toSafeHttpUrl`, pagination limits (`20`/`32`/`100`), `InvalidCursorError`, strict base64 cursor helpers, and page URL builders.
- `src/server/schema.ts` — Declarative Drizzle SQLite schema (`radioStation` table — tags stored as a JSON array in `tags` and filtered via `json_each` — plus secondary indexes matching `stations.sqlite`). **Server-only.**
- `src/server/db.ts` — Lazy read-only Drizzle (`drizzle-orm/node-sqlite`) + `node:sqlite` (`DatabaseSync`) singleton (`getDb()`, `DrizzleDb`, `resolveDbPath()`, `setDbForTesting()`, `closeDb()`) with optional `STATIONS_DB_PATH` override and multi-environment path resolution. **Server-only.**
- `src/server/data/stations.sqlite` — Committed, vacuumed read-only SQLite station catalog (copied into Nitro's server output dir via `vite.config.ts` `compiled` hook). **Server-only.**
- `src/server/repositories/stations.repo.ts` — All Drizzle SQLite queries (`countStations`, `getStationById`, `getRelatedStations`, `listDistinctCountries`, `rowid`-sampled `getRandomStations`, keyset-paginated `getStationsPaginated`, enforcing `deleted_at IS NULL`). **Sole importer of `src/server/db.ts`.**
- `drizzle/` — Drizzle Kit migrations. `<timestamp>_baseline/` is an intentionally empty (no-op) migration whose `snapshot.json` records the existing catalog schema; never replace it with `CREATE TABLE` DDL. Run `pnpm db:migrate` only with `STATIONS_DB_PATH` pointing at a catalog copy.
- `drizzle.config.ts` — Drizzle Kit CLI configuration targeting SQLite (`src/server/schema.ts`, `tablesFilter` restricting introspection to `radio_station*`, `STATIONS_DB_PATH` or `src/server/data/stations.sqlite`).
- `src/server/services/stations.service.ts` — Station business logic and error sanitization shared by UI RPCs and REST API. **Server-only.**
- `src/server/functions/stations.fn.ts` — TanStack Start `createServerFn` RPC handlers (`fetchStations`, `fetchCountries`, `fetchStationCount`, `fetchStationProfile`) with runtime input validation. (No `Cache-Control` here — those headers would leak onto SSR HTML when loaders call these RPCs; cache at REST/`headers()` instead.)
- `src/server/handlers/stations.api.ts` — HTTP handler for `GET /api/radio/stations` (`q`, `cursor`, `before`, `pageSize`, `sortBy`, `order`, `country`, `language`, `tag`, `Cache-Control`, CORS).
- `src/features/stations/` — Discovery UI (`CountryFilterBar`, `StationGrid`, `StationCard`, `StationAvatar`, `StationProfile`) and URL search parser (`search.ts`).
- `src/features/favorites/` — Browser `localStorage`-persisted station favorites store (`storage.ts`, `favoritesStore.ts`).
- `src/features/player/` — Audio player (`PlayerContext` with filtered queue navigation + next-page continuation, `playStation` / `playRequestId`, `useAudio`, sticky `Player`). Cards start playback via `playStation`; `setCurrentStation` is silent (e.g. home preselect).
- `src/features/about/components/` — About page sections (`AboutHero`, `StationCountCard`, `AboutBio`, `BuyMeCoffeeCard`, `ConnectSection`, `InspirationSection`, `ApiDocs`, `AboutFooter`).
- `src/components/layout/` — App shell (`RootDocument` with DEV-gated Devtools, router-backed `Header` with mobile `About` link).
- `src/components/ui/` — Reusable presentational primitives (`BrandIcons`, `ExternalCard`, `NotFound`).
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
pnpm db:generate                     # Generate SQL migrations into ./drizzle from src/server/schema.ts
pnpm db:migrate                      # Apply generated migrations against STATIONS_DB_PATH or stations.sqlite
pnpm stations:add                    # Interactively add a new station (preview + confirm) into radio_station (tags as JSON array)
pnpm streams:check -- --dry-run      # Check active stream_url entries in parallel and soft-delete dead stations (omit --dry-run to write)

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

1. **Path aliases**: Always use `@/*` (`src/*`) for imports inside `src/`. Never add relative cross-directory imports inside `src/`.
2. **Strict server-only boundary**:
   - Only `src/server/repositories/*` may import `src/server/db.ts`.
   - Never import `src/server/db.ts`, `src/server/schema.ts`, `src/server/repositories/*`, `src/server/services/*`, or `src/server/handlers/*` into client components or contexts. Expose server data to the client strictly through `src/server/functions/*` (`createServerFn`) or route `server.handlers`.
   - Keep `src/domain/*` pure isomorphic TypeScript (zero React, TanStack, or `node:*` runtime imports).
3. **Read-only SQLite runtime**: `src/server/db.ts` always opens `stations.sqlite` with `{ readOnly: true }`. Never write to `stations.sqlite` at runtime or introduce `-wal`/`-shm` sidecar files.
4. **Validate all server inputs & external URLs**: Never use identity `.validator((data) => data)` functions; validate bounds and sanitize errors before returning to clients. Pass external `homepageUrl` links through `toSafeHttpUrl()`.
5. **Preserve public API contract**: `GET /api/radio/stations` returns `pagination.prevPage` (using `before`) and supports `q` search. Keep handler tests (`src/server/handlers/stations.api.test.ts`), `ApiDocs.tsx`, and `README.md` in sync.
6. **Dual production targets**: Both Docker (`node-server`) and Netlify (`netlify`) are active targets — ensure `vite.config.ts` copies `stations.sqlite` into Nitro's `serverDir`, keep the Netlify zipped function package well below 50 MB, and verify both Nitro builds after runtime upgrades.
7. **Do not edit generated files**: `src/routeTree.gen.ts` is a generated artifact.
8. **Commits & Releases**: Use Conventional Commits (`feat:`, `fix:`, `chore:`, `refactor:`, `docs:`, `test:`). Merging to `main` triggers Release Please after CI passes.
