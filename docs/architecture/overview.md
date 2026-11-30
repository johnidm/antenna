# Architecture Overview

This document describes the **implemented architecture** of **Antenna** after completing the architecture modernization roadmap (`T1`–`T14`).

---

## 1. System Purpose

Antenna is a full-stack web application for discovering, filtering, and streaming live internet radio stations stored in PostgreSQL. It provides:

1. **Interactive SSR Web UI** (`/` and `/about`): Minimalist monochrome light/dark React 19 UI with URL-driven search and country filtering, playable random discovery, station cards that navigate to profiles and start the sticky `Player` via `playStation`, and filtered queue navigation.
2. **Public REST API** (`GET /api/radio/stations`): Read-only, cursor-paginated JSON endpoint supporting case-insensitive name search (`q`), sorting (`name`, `country`), and filtering (`country`, `language`, `tag`) with explicit `Cache-Control` and CORS headers.

There is no authentication, write API, or runtime background worker.

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    Browser["Browser (React 19 + TanStack Router)"]
    ApiClient["External HTTP Clients"]

    subgraph Server["Nitro Server Runtime (Docker node-server / Netlify)"]
        SSR["TanStack Start SSR & File Router\n(/ validateSearch + loader, /about loader)"]
        ServerFns["Server Functions\n(src/server/functions/stations.fn.ts)"]
        ApiHandler["REST API Handler\n(src/server/handlers/stations.api.ts)"]
        Service["Station Service\n(src/server/services/stations.service.ts)"]
        Repo["Station Repository\n(src/server/repositories/stations.repo.ts)"]
        DbClient["Lazy Prisma 7 + PrismaPg Pool\n(src/server/db.ts)"]
    end

    PG[("PostgreSQL 15\nradio_station + pg_trgm GIN index")]
    Streams["External Third-Party\nRadio Streams & Station Logos"]

    Browser -- "SSR HTML + URL Navigation (?q, ?country)" --> SSR
    Browser -- "Validated GET RPCs (fetchStations, countries, count)" --> ServerFns
    Browser -- "Direct HTML5 <audio> & <img>" --> Streams
    ApiClient -- "GET /api/radio/stations" --> ApiHandler

    SSR --> ServerFns
    ServerFns --> Service
    ApiHandler --> Service
    Service --> Repo
    Repo --> DbClient
    DbClient -- "Env-tunable pg.Pool / TCP" --> PG
```

---

## 3. Application Entry Points

| Entry Point | File | Responsibility |
|---|---|---|
| Router factory | `src/router.tsx` | Instantiates TanStack Router with generated `routeTree`, `scrollRestoration: true`, `defaultPreload: 'intent'`, `defaultPreloadStaleTime: 0`. |
| Root shell | `src/routes/__root.tsx` → `src/components/layout/RootDocument.tsx` | Renders `<html>`/`<head>`/`<body>`, inline theme script, `DEFAULT_META`, favicon & `/site.webmanifest` links, `PlayerProvider`, `Header`, outlet, `Player`, DEV-gated `TanStackDevtools`, and `NotFound`. |
| Discovery route | `src/routes/index.tsx` | Validates `{ q?, country? }` URL search params (`validateSearch`), runs parallel SSR `loader` (`countries`, `totalStations`, initial stations), syncs filtered queue to `PlayerContext`, and handles incremental `"See more"` pagination. |
| About route | `src/routes/about.tsx` | SSR `loader` fetches station count via `getStationCount()`, `package.json` version, and UTC copyright year; sets HTTP `Cache-Control` headers. |
| Public REST API | `src/routes/api/radio/stations.ts` → `src/server/handlers/stations.api.ts` | Parses/validates query params (`q`, `cursor`, `before`, `pageSize`, `sortBy`, `order`, `country`, `language`, `tag`), calls `listStationsForApi`, returns `{ data, pagination }` with `Cache-Control` and `Access-Control-Allow-Origin: *`. |
| Docker startup | `entrypoint.sh` | Applies Prisma migrations (`prisma migrate deploy`), then executes `node .output/server/index.mjs`. |
| Database seeding | `prisma/seed.ts` | Idempotent Node 24 CSV seeder defaulting to `prisma/fixtures/sample-stations.csv` (or custom `SEED_CSV_PATH`). |

---

## 4. Key Request & Data Flows

### 4.1 Station Discovery & Filtering (`/`)
1. Navigating to `/`, `/?q=rock`, or `/?country=Brazil` validates search params with `parseStationsSearch()` (`src/features/stations/search.ts`).
2. The SSR route `loader` fetches `fetchCountries()`, `fetchStationCount()`, and `fetchStations()` in parallel (`Promise.all`), returning hydrated initial HTML with zero client waterfall.
3. Typing in `Header` debounces (`400ms`) a router navigation (`replace: true` on `/`, push navigation from `/about` → `/?q=...`), keeping URL, browser history, and input synchronized.
4. Clicking `"See more"` appends cursor-paginated pages via `fetchStations` while `StationsPage` derives synchronous reset state whenever `stationsResult` changes.

### 4.2 Audio Playback & Filtered Queue Navigation
- **Global sticky player** (`src/features/player/components/Player.tsx`): Single `<audio>` element bound to `PlayerContext.currentStation`. Watches `playRequestId` to start/retry playback (via `playStation`, `playPrev`, `playNext`). Syncs `volume` and `muted` on every `<audio>` mount/change, renders broken-logo fallback via `StationAvatar`, and steps `Previous`/`Next` through the user's active filtered/searched playable queue (automatically fetching the next page via `fetchStations` when `hasMore` is `true`, and persisting queue state across route navigation to `/about`).
- **Silent vs explicit select**: Home silently preselects the first playable station with `setCurrentStation` (no autoplay). Card/profile Play buttons call `playStation`, which sets the station and increments `playRequestId` so the sticky player starts (or retries) playback.

### 4.3 Public REST API (`GET /api/radio/stations`)
- Validates `pageSize` (`1..100`, default `20`), `sortBy` (`name | country`), `order` (`asc | desc`), trimmed/bounded `q`, `country`, `language`, `tag`, and strict base64 `cursor`/`before` IDs.
- Returns `{ data: Station[], pagination: { nextCursor, nextPage, prevPage, hasMore, pageSize } }` with `Cache-Control: public, max-age=60, s-maxage=300, stale-while-revalidate=600` and `Access-Control-Allow-Origin: *`.
- Maps invalid/missing cursors to structured HTTP `400` JSON and unexpected DB failures to sanitized HTTP `500` JSON.

---

## 5. Data Model & Persistence

`prisma/schema.prisma` defines the `RadioStation` model (`radio_station` table) with:
- Primary key `id` (UUIDv7), unique `stream_url`, B-tree indexes on `country`, `language`, `name`, GIN index on `tags`, and a `pg_trgm` GIN trigram index `radio_station_name_trgm_idx` (`prisma/migrations/20261129153600_add_name_trgm_index/migration.sql`) accelerating `ILIKE '%query%'` substring searches.
- Random discovery (`getRandomStations`) uses PostgreSQL `TABLESAMPLE SYSTEM (5)` filtered to `stream_url IS NOT NULL` for O(1)-page sampling on large catalogs, with an automatic safe fallback for small/test tables.
- `src/server/db.ts` lazily instantiates `PrismaClient` + `PrismaPg` with explicit `DATABASE_URL` validation and environment-tunable pool limits (`PG_POOL_MAX` defaults to `3` on Netlify, `10` on Docker/Node).

---

## 6. Build, Verification & Deployment

- **Dual Nitro Targets**: `vite.config.ts` selects `netlify` when `NETLIFY` is set, otherwise `node-server` (`Dockerfile` + `compose.yml`).
- **Slim Docker Image**: 4-stage `Dockerfile` isolates minimal `prisma` + `dotenv` migration deps in `migrate-deps`, excludes `prisma/data/` and `prisma/fixtures/`, and copies only `.output/`, schema, and migrations into the non-root `antenna:nodejs` runner.
- **CI Gates** (`.github/workflows/ci.yml`): `pnpm install --frozen-lockfile` → `pnpm typecheck` → `pnpm lint` (Biome) → `pnpm test` (Vitest, 59 tests across 9 files) → `pnpm knip` → `pnpm build`, triggering Release Please on `main`.
