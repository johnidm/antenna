# Architecture Overview

This document describes the **current implemented architecture** of **Antenna** (`v0.1.2`), grounded directly in the repository source code. For the proposed future architecture and migration plan, see [Target Architecture](../refactoring/target-architecture.md) and [Refactoring Roadmap](../refactoring/roadmap.md).

---

## 1. System Purpose

Antenna is a full-stack web application for browsing, searching, filtering, and streaming live internet radio stations stored in a PostgreSQL database (~62,023 stations in the tracked CSV dataset). It provides:

1. **Interactive Web UI** (`/` and `/about`): Monochrome light/dark React 19 UI with country filtering, debounced text search, random station discovery, inline card preview playback, and a persistent sticky audio player bar.
2. **Public REST API** (`GET /api/radio/stations`): Read-only, cursor-paginated JSON endpoint supporting sorting (`name`, `country`) and filtering (`country`, `language`, `tag`).

There is currently **no authentication, no write/mutation endpoints, and no background job runner**.

---

## 2. High-Level System Architecture

```mermaid
flowchart TB
    Browser["Browser (React 19 + TanStack Router)"]
    ApiClient["External HTTP Clients"]

    subgraph Server["Nitro Server Runtime (Node Server / Netlify)"]
        SSR["TanStack Start SSR & File Router"]
        ServerFns["Server Functions (createServerFn RPC)"]
        RestApi["REST Handler (GET /api/radio/stations)"]
        Repo["Station Repository (src/lib/repositories/stations.ts)"]
        DbClient["Prisma 7 Client + @prisma/adapter-pg (src/lib/db.ts)"]
    end

    PG[("PostgreSQL 15\nradio_station table")]
    Streams["External Third-Party\nRadio Stream & Logo URLs"]

    Browser -- "SSR HTML + Hydration" --> SSR
    Browser -- "GET RPC (fetchStations, fetchCountries,\nfetchStationCount, next/prev)" --> ServerFns
    Browser -- "Direct HTML5 <audio> & <img>" --> Streams
    ApiClient -- "GET /api/radio/stations" --> RestApi

    SSR --> ServerFns
    ServerFns --> Repo
    ServerFns -. "direct db bypass\n(count, countries, about)" .-> DbClient
    RestApi --> Repo
    Repo --> DbClient
    DbClient -- "pg Pool / TCP" --> PG
```

---

## 3. Application Entry Points

| Entry Point | File | Responsibility |
|---|---|---|
| Router factory | `src/router.tsx` | Instantiates TanStack Router with generated `routeTree`, `scrollRestoration: true`, `defaultPreload: 'intent'`, `defaultPreloadStaleTime: 0`. |
| Root layout & HTML shell | `src/routes/__root.tsx` → `src/components/ui/Root.tsx` | Renders `<html>`/`<head>`/`<body>`, inline theme-init script, `DEFAULT_META`, global CSS, `SearchProvider`, `PlayerProvider`, `Header`, page outlet, `Player`, `TanStackDevtools`, and `NotFound`. |
| Home / Discovery route | `src/routes/index.tsx` | Station explorer (`/`). No route `loader`; loads countries, total count, and initial/filtered stations via `useEffect` calling `createServerFn` RPCs. |
| About route | `src/routes/about.tsx` | Static & informational page (`/about`) with live station count and `package.json` version fetched via SSR route `loader` (`getAboutData`). |
| Public REST API route | `src/routes/api/radio/stations.ts` | Server route handler (`GET`) exposing cursor-paginated `RadioStation` JSON. |
| Production container startup | `entrypoint.sh` | Runs `prisma migrate deploy`, then launches `node .output/server/index.mjs`. |

---

## 4. Request & Data Flows

### 4.1 Station Discovery & Filtering (`/`)
1. `RootDocument` mounts `SearchProvider`, `PlayerProvider`, `Header`, route content, and `Player`.
2. On mount of `StationsPage` (`src/routes/index.tsx:80-91`), three independent client-side `createServerFn` calls fire:
   - `fetchCountries()` → `SELECT DISTINCT country FROM radio_station WHERE country IS NOT NULL ORDER BY country ASC`
   - `fetchStationCount()` → `SELECT COUNT(*) FROM radio_station`
   - `fetchStations({ query, country, cursorId, pageSize: 32 })`
3. In `fetchStations` (`src/lib/services/stations.ts:34-58`):
   - **Discovery mode** (no `query`, no `country`, no `cursorId`): calls `getRandomStations(pageSize)` (`COUNT(*)` + `OFFSET randomSkip`). Returns `hasMore: false`.
   - **Filtered / Search mode** (`query`, `country`, or `cursorId` present): calls `getStationsPaginated(...)` sorted by `name ASC, id ASC` with `pageSize + 1` lookahead.
4. Typing in `Header` updates `SearchContext.query`, debounced by `400ms` into `submittedQuery` (or immediately on form submit), triggering a new `fetchStations` call with stale-response suppression via `requestIdRef`.
5. Once `items` load, `StationsPage` preselects the first playable station (`streamUrl != null`) into `PlayerContext.currentStation` without auto-playing.

### 4.2 Audio Playback
Two separate UI controls render independent HTML5 `<audio preload="none">` elements:
- **Global sticky player** (`src/components/Player.tsx`): Bound to `PlayerContext.currentStation`, uses `useAudio({ src, autoPlayOnSrcChange: true })`. Provides Play/Pause, Previous/Next station (server RPC via `getPreviousStation`/`getNextStation` ordered by `id`), mute toggle, and volume slider.
- **Card inline preview** (`src/components/InlinePlayer.tsx`): Mounted inside each playable station card, uses `useAudio({ src })` without auto-play.
- **Mutual exclusion**: `src/lib/audioRegistry.ts` tracks a single module-level `active: HTMLAudioElement | null` and calls `.pause()` on the previous element whenever another element calls `claim(el)`.

### 4.3 Public REST API (`GET /api/radio/stations`)
1. Parses `cursor`, `before`, `pageSize` (clamped `1..100`, default `20`), `sortBy` (`name | country`), `order` (`asc | desc`), `country`, `language`, and `tag` from `getRequestUrl().searchParams`.
2. Decodes base64 `cursor` / `before` via `atob` (`src/lib/pagination.ts`), returning `400` on decode failure.
3. Queries `getStationsPaginated(...)` directly in `src/lib/repositories/stations.ts`.
4. Encodes `nextCursor` / `prevCursor` via `btoa` and returns `{ data, pagination: { nextCursor, nextPage, prevPage, hasMore, pageSize } }`.

---

## 5. Data Model & Persistence

Database schema (`prisma/schema.prisma`):

```prisma
model RadioStation {
  id          String   @id @default(uuid(7))
  name        String
  country     String?
  countryCode String?  @map("country_code")
  language    String?
  streamUrl   String?  @unique @map("stream_url")
  homepageUrl String?  @map("homepage_url")
  logoUrl     String?  @map("logo_url")
  tags        String[]

  @@index([country])
  @@index([language])
  @@index([name])
  @@index([tags], type: Gin)
  @@map("radio_station")
}
```

- **Single entity**: `RadioStation` (no relations, no timestamps, no audit/health-check fields).
- **Migrations**: Single initial migration `prisma/migrations/20260422234902_init_db/migration.sql`.
- **Prisma 7 configuration**: `prisma.config.ts` loads `DATABASE_URL` via `dotenv/config` for CLI commands; runtime connects through `@prisma/adapter-pg` in `src/lib/db.ts` using a `globalThis` singleton in non-production environments.
- **Seeding / Ingestion**: No automated seed script is tracked in git. Local data preparation uses gitignored artifacts (`data/generate-inserts.ipynb`, `data/insert_stations.sql`, `populate.sh`) alongside a tracked 12 MB CSV (`prisma/data/stations.csv`).

---

## 6. Build, Testing & Deployment Architecture

| Concern | Current Implementation |
|---|---|
| **Build pipeline** | `vite build` with `@tanstack/devtools-vite`, `nitro/vite`, `@tailwindcss/vite`, `@tanstack/react-start/plugin/vite`, `@vitejs/plugin-react`. |
| **Deployment targets** | Dual Nitro preset in `vite.config.ts`: `NITRO_PRESET` override, else `netlify` when `process.env.NETLIFY` is truthy (`netlify.toml`), else `node-server` (`Dockerfile` + `compose.yml`). |
| **Container runtime** | 3-stage `Dockerfile` (`node:24-alpine`), non-root user `antenna:nodejs`, `HEALTHCHECK` against `http://localhost:3000/`, migrations executed at container start via `entrypoint.sh`. |
| **CI/CD** | `.github/workflows/ci.yml` runs `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm knip`, `pnpm build` on pushes/PRs to `main`. `.github/workflows/release-please.yml` runs Release Please after `CI` succeeds on `main`. |
| **Testing** | Vitest `4.1.10` configured with `passWithNoTests: true` in `vite.config.ts`. Currently **0 test files** exist in the repository. |
| **Static checks** | Knip `6.31.0` runs in CI (`knip.json`). `tsc --noEmit` is **not** in CI and currently fails due to deprecated `baseUrl` in `tsconfig.json`. No ESLint/Biome/Prettier configured. |
