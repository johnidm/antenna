# Target Architecture

This document defines the **proposed target architecture** for **Antenna**. It preserves all existing business behavior and public API contracts while establishing strict module boundaries, testability, SSR performance, and operational reliability — without overengineering.

---

## 1. Architectural Principles

1. **Right-sized modularity**: Antenna has one core data domain (`stations`) and one rich client interaction domain (`player`). Use clean vertical feature folders + a thin server layer rather than heavy multi-package or enterprise DI abstractions.
2. **Strict Server / Client Separation**: All code importing Prisma or `DATABASE_URL` lives exclusively under `src/server/`. Client components and contexts only consume typed `createServerFn` wrappers (`src/server/functions/*`) or route `loader` data.
3. **Single Source of Truth for Domain Contracts**: Canonical DTOs, sort/order enums, pagination limits, cursor codecs, and URL validators live in isomorphic `src/domain/` with zero React or Prisma runtime imports.
4. **Thin Route Adapters**: Routes (`src/routes/*`) parse URL/request parameters, call server functions or services, and compose feature views. Both `/` and `/about` leverage TanStack Start SSR loaders; `GET /api/radio/stations` delegates business logic to the same station service as the UI.
5. **URL as Source of Truth for Discovery State**: Search (`q`) and country (`country`) filters live in TanStack Router search params on `/`, enabling SSR hydration, shareable URLs, browser history, and seamless cross-route search from `/about`.
6. **Defense-in-Depth at Every Boundary**: Validate all untrusted inputs (query params, RPC payloads, cursors, external URLs) at the entry boundary and map internal database errors to safe client-facing error envelopes.

---

## 2. Target Directory Structure

```text
src/
├── routes/                         # Thin HTTP & SSR route adapters only
│   ├── __root.tsx                  # Root shell, head metadata, NotFound & Error boundaries
│   ├── index.tsx                   # validateSearch ({ q?, country? }) + SSR loader + StationsPage
│   ├── about.tsx                   # SSR loader (calls server/functions) + About composition
│   └── api/
│       └── radio/
│           └── stations.ts         # Thin REST adapter -> validation -> stations.service -> JSON + headers
│
├── server/                         # Strictly server-only code (never imported directly by UI)
│   ├── db.ts                       # Validated DATABASE_URL, tuned pg.Pool + PrismaPg singleton
│   ├── repositories/
│   │   └── stations.repo.ts        # ALL Prisma queries (paginated, random, next/prev, count, countries)
│   ├── services/
│   │   └── stations.service.ts     # Business rules (discovery vs filtered, cursor slicing, error mapping)
│   └── functions/
│       └── stations.fn.ts          # TanStack Start createServerFn RPCs with runtime input validation
│
├── domain/                         # Pure isomorphic types & utilities (zero React, zero Prisma runtime)
│   ├── station.ts                  # Station DTO, SortField, Order, StationFilters, toSafeHttpUrl()
│   └── pagination.ts               # Pagination limits, strict cursor encode/decode, page URL builders
│
├── features/                       # Vertical UI feature modules
│   ├── stations/
│   │   ├── components/
│   │   │   ├── CountryFilterBar.tsx    # Scrollable pills + ResizeObserver + lucide chevrons
│   │   │   ├── StationCard.tsx         # Card layout, safe homepage link, broken-logo handling
│   │   │   ├── StationAvatar.tsx       # Logo with onError fallback to boring-avatars / initial
│   │   │   └── StationGrid.tsx         # Responsive grid, loading/empty/error states, "See more"
│   │   └── hooks/                      # Optional client pagination hook for incremental "See more"
│   ├── player/
│   │   ├── context/
│   │   │   └── PlayerContext.tsx       # Client playback state & filtered queue navigation (zero server imports)
│   │   ├── hooks/
│   │   │   ├── useAudio.ts             # Hardened <audio> lifecycle + volume/mute sync
│   │   │   └── audioRegistry.ts        # Single-active-audio coordinator between Player & InlinePlayer
│   │   └── components/
│   │       ├── Player.tsx              # Persistent bottom bar + StationAvatar fallback
│   │       └── InlinePlayer.tsx        # Independent card preview player (retryable on error)
│   └── about/
│       └── components/
│           ├── AboutHero.tsx
│           ├── StationCountCard.tsx
│           ├── AboutBio.tsx
│           ├── BuyMeCoffeeCard.tsx
│           ├── ConnectSection.tsx
│           ├── InspirationSection.tsx
│           ├── InspirationItem.tsx
│           ├── ApiDocs.tsx             # Kept in sync with domain/pagination & REST contract
│           └── AboutFooter.tsx
│
├── components/                     # Shared cross-feature layout & pure UI primitives
│   ├── layout/
│   │   ├── RootDocument.tsx        # HTML shell, theme script, providers, DEV-gated Devtools
│   │   └── Header.tsx              # Router-backed search input + mobile-accessible navigation
│   └── ui/
│       ├── BrandIcons.tsx
│       ├── Equalizer.tsx
│       ├── ExternalCard.tsx
│       └── NotFound.tsx
│
├── config/                         # Static configuration & SEO metadata
│   ├── links.ts
│   └── meta.ts
│
├── router.tsx
├── routeTree.gen.ts                # Generated — do not edit
└── styles.css
```

---

## 3. Target Dependency Flow

```mermaid
flowchart TB
    subgraph Routes["src/routes (Thin Adapters)"]
        PageRoutes["index.tsx / about.tsx"]
        ApiRoute["api/radio/stations.ts"]
    end

    subgraph Features["src/features & src/components"]
        StationsUI["features/stations"]
        PlayerUI["features/player"]
        AboutUI["features/about"]
        LayoutUI["components/layout & ui"]
    end

    subgraph Domain["src/domain (Pure Isomorphic)"]
        StationDomain["station.ts"]
        PaginationDomain["pagination.ts"]
    end

    subgraph Server["src/server (Server-Only)"]
        ServerFns["functions/stations.fn.ts"]
        StationSvc["services/stations.service.ts"]
        StationRepo["repositories/stations.repo.ts"]
        Db["db.ts"]
    end

    PG[("PostgreSQL 15")]

    PageRoutes --> StationsUI
    PageRoutes --> AboutUI
    PageRoutes --> ServerFns
    LayoutUI --> PlayerUI
    PlayerUI --> ServerFns
    StationsUI --> PlayerUI
    StationsUI --> Domain
    PlayerUI --> Domain
    AboutUI --> Domain

    ApiRoute --> StationSvc
    ApiRoute --> Domain

    ServerFns --> StationSvc
    ServerFns --> Domain
    StationSvc --> StationRepo
    StationSvc --> Domain
    StationRepo --> Db
    StationRepo --> Domain
    Db --> PG
```

### Enforced Dependency Rules
1. `src/domain/*` has **zero** imports from `src/server/*`, `src/features/*`, `src/routes/*`, `react`, or `generated/prisma/*`.
2. `src/server/repositories/*` is the **only** layer permitted to import `src/server/db.ts` or `generated/prisma/*`.
3. `src/features/*` and `src/components/*` may **never** import from `src/server/db.ts`, `src/server/repositories/*`, or `src/server/services/*` — only `src/server/functions/*` (TanStack Start `createServerFn` RPC boundaries).
4. `src/routes/api/*` calls `src/server/services/*` (never `db.ts` or `repositories/*` directly).
5. All internal imports use `@/*`; `#/*` is retired once migrated.

---

## 4. Key Architectural Decisions & Trade-Offs

### AD-1: URL Search Params (`validateSearch`) + Route `loader` on `/` vs `SearchContext` + `useEffect`
- **Decision**: Move search query (`q`) and active country (`country`) into `/` route search params (`validateSearch`) and fetch initial stations, countries, and total count in the `/` route `loader`. Replace `SearchContext` with router navigation (`useNavigate` / `useSearch` from TanStack Router).
- **Pros**: True SSR HTML on initial load (faster LCP, better SEO), bookmarkable/shareable filter URLs, browser back/forward support, and submitting search from `/about` automatically navigates to `/?q=...`.
- **Cons / Trade-offs**: Debounced typing must carefully update search params with `replace: true` to avoid polluting browser history on every pause; incremental "See more" cursor pagination stays in local component state (reset whenever `q` or `country` changes) to avoid storing large page lists in the URL.

### AD-2: Thin Service + Repository Split (`stations.service.ts` + `stations.repo.ts`) vs Merging Them
- **Decision**: Keep a minimal two-file split inside `src/server/`: `stations.repo.ts` encapsulates Prisma queries and row-to-DTO mapping; `stations.service.ts` holds discovery-vs-paginated branching, clamping/validation rules, and safe error translation.
- **Pros**: Both `GET /api/radio/stations` and `createServerFn` RPCs share one business logic path; `stations.service.ts` can be unit tested in milliseconds with a mocked repository while `stations.repo.ts` is covered by focused DB tests.
- **Cons / Trade-offs**: Slight indirection for simple passthrough calls (`count`, `countries`). Avoid creating additional layers (e.g., use-case classes, DI containers) while the app remains single-domain.

### AD-3: Zero-Dependency Runtime Validators vs Adding a Schema Library (Zod / Valibot)
- **Decision**: Start with small, pure TypeScript validation/parsing functions in `src/domain/` (for `pageSize`, `sortBy`, `order`, `cursor`, `id`, and safe `http(s):` URLs) — requiring **zero new dependencies**. Re-evaluate adopting Zod or Valibot only if write endpoints, auth, or complex nested payloads are introduced.
- **Pros**: Zero bundle overhead, no dependency churn, immediate unit testability, directly adheres to keeping the stack lean.
- **Cons / Trade-offs**: Manual parsers are slightly more verbose than declarative schemas if endpoint count grows beyond 5–10 routes.

### AD-4: PostgreSQL Trigram Index (`pg_trgm` GIN) vs Full-Text Search (`tsvector`)
- **Decision**: Add `pg_trgm` extension + `GIN (name gin_trgm_ops)` index on `radio_station.name`.
- **Pros**: Directly accelerates existing Prisma `{ name: { contains: query, mode: 'insensitive' } }` (`ILIKE '%query%'`) queries with **zero change** to search matching semantics — preserving partial substring hits crucial for radio names/callsigns (e.g., `"80s"`, `"bbc"`, `"fm"`, `"rock"`).
- **Cons / Trade-offs**: Larger index footprint than B-tree and requires `CREATE EXTENSION IF NOT EXISTS pg_trgm` (supported on PostgreSQL 15 and Supabase). Does not provide stemming/ranking like `tsvector`; full-text search can be layered later if multi-field relevance ranking is desired.

### AD-5: Audio Engine & Filtered Queue Navigation (Confirmed)
- **Decisions**:
  1. **Keep `InlinePlayer` as a separate preview player**: `InlinePlayer` retains its own `<audio>` element inside each station card, coordinated with the global sticky `Player` via `audioRegistry.ts` so only one stream plays at a time. Unused `playStation` / `playRequestTick` dead code is removed.
  2. **Filtered/searched queue for `Player` Previous/Next**: `PlayerContext` maintains the active playable queue synced from the user's current list on `/` (whether discovery, country-filtered, or searched), plus optional pagination continuation via `fetchStations` when `hasMore` is `true` in filtered/search mode. The global ID-ordered `getNextStation` / `getPreviousStation` queries are retired.
- **Pros**: Matches user mental model (Next/Prev stays inside the active search/country results), works instantaneously in-memory even after navigating to `/about`, eliminates 2 global-ID RPCs, and preserves instant card preview without replacing the active station in the bottom bar.
- **Cons / Trade-offs**: Maintaining two `<audio>` lifecycles (`Player` + `InlinePlayer`) keeps `audioRegistry.ts` necessary, and `Player` volume/mute only applies to the global bar (not inline card previews).

### AD-6: Public REST API Contract & Text Search `q` (Confirmed)
- **Decision**: Preserve the live wire contract (`GET /api/radio/stations`, `pagination.prevPage`, `before` query param), fix documentation (`ApiDocs.tsx`, `README.md`, `docs/updating-dependencies.md`) to match reality, and expose a new optional `q` query parameter for case-insensitive station name search (reusing the existing `query` filter already implemented in `getStationsPaginated`).
- **Pros**: Zero breaking changes for existing callers, parity between web UI search and public API, and automatic cursor URL preservation (`nextPage`/`prevPage` retain `q`).
- **Cons / Trade-offs**: Public `q` search increases exposure to wildcard `ILIKE '%...%'` queries, making the `pg_trgm` GIN index (`T12`) a high-priority follow-up (and trimming/bounding `q` max length essential in `T4`/`T7`).

### AD-7: Dual Hosting Targets — Docker (`node-server`) & Netlify Serverless (Confirmed)
- **Decision**: Support **both** Docker (`node-server`) and Netlify (`netlify`) as first-class deployment targets. Configure `src/server/db.ts` with env-tunable `pg.Pool` limits (`PG_POOL_MAX`, `PG_IDLE_TIMEOUT_MS`, `PG_CONN_TIMEOUT_MS`), rely on standard HTTP `Cache-Control` headers (`public, s-maxage=300, stale-while-revalidate=600`) rather than server-only in-memory caches, and keep the Docker image slim by excluding `prisma/data/stations.csv` and test/build `devDependencies`.
- **Pros**: Identical caching and runtime semantics across serverless CDN and containerized Node deployments; safe connection management for Supabase/PostgreSQL in both topologies.
- **Cons / Trade-offs**: Requires verifying both Nitro presets (`node-server` and `netlify`) during framework/runtime upgrades (`T14`), and HTTP cache TTLs introduce brief staleness after catalog updates.

### AD-8: Catalog Seeding & Dataset Hygiene (Confirmed)
- **Decision**: Track a small sample fixture (30–50 stations) plus an idempotent `prisma/seed.ts` for reproducible local dev and CI integration tests, while untracking the 12 MB `prisma/data/stations.csv` from git and excluding `prisma/data/` from `.dockerignore` and the Docker runner stage. Full dataset imports remain supported via an explicit external file path argument/env var (`SEED_CSV_PATH`).
- **Pros**: Fast clean-clone onboarding, smaller git repository and Docker image, deterministic test fixtures.
- **Cons / Trade-offs**: Importing the full ~62k station dataset requires providing the CSV out-of-band (documented in `README.md`).

---

## 5. Testing & Validation Strategy

| Layer | Tooling | Scope & Target Coverage |
|---|---|---|
| **Domain & Pure Utilities** (`src/domain/*`, `audioRegistry.ts`) | Vitest (Node env) | 100% branch coverage: cursor encode/decode/reject invalid, pagination URL builders (`nextPage`, `prevPage`, preserving filters), `pageSize` clamping, `toSafeHttpUrl` (blocking `javascript:`, `data:`, malformed URLs). |
| **Server Services** (`src/server/services/*`) | Vitest with mocked repo | Discovery vs paginated branching, backwards `beforeId` slicing (boundary cases: 0 items, `< pageSize`, `=== pageSize`, `pageSize + 1`), error sanitization (no Prisma stack/message leak). |
| **Repositories** (`src/server/repositories/*`) | Vitest integration suite against ephemeral Postgres 15 (CI service container) | `getRandomStations` with `0`, `5`, and `50` rows; `getStationsPaginated` forward & backward cursor traversal with ties, filters (`query`, `country`, `language`, `tag`), and non-existent cursor handling; `getNextStation` / `getPreviousStation` skipping `streamUrl = null`. |
| **REST API Route** (`GET /api/radio/stations`) | Vitest handler tests | Query parsing defaults/clamping, `400` on invalid `cursor`/`before`, `500` structured JSON on repo failure, exact response shape snapshot (`data`, `pagination.prevPage`, `nextPage`, `nextCursor`, `hasMore`, `pageSize`), `Cache-Control` / CORS headers. |
| **Client Hooks & Key Components** (`useAudio`, `Player`, `CountryFilterBar`, `StationCard`) | Vitest + `jsdom` (already installed) | Volume sync on late `<audio>` mount, broken logo `onError` fallback, retry after stream error, keyboard activation (`Enter`/`Space`), safe external link filtering. |
| **Static Quality Gates (CI)** | `pnpm typecheck`, `pnpm test`, `pnpm knip`, `pnpm lint`, `pnpm build` | Every PR to `main` must pass all gates with `passWithNoTests: false`. |

---

## 6. Confirmed Product & Architecture Decisions

All key product and infrastructure choices have been confirmed and incorporated above:

1. **Production hosting**: Support **both** Docker (`node-server`) and Netlify (`netlify`).
2. **Inline preview UX**: `InlinePlayer` remains an independent card preview `<audio>` element coordinated with `Player` via `audioRegistry.ts`.
3. **Player Next/Prev scope**: `Previous` / `Next` in the bottom `Player` step through the user's current filtered/searched station list (replacing global DB `id` stepping in `T10`).
4. **Public REST API**: Preserve `pagination.prevPage` / `before` contract and expose text search (`q`) on `GET /api/radio/stations` (`T7`), backed by the `pg_trgm` index (`T12`).
5. **Catalog seeding**: Add a tracked small sample fixture + `prisma/seed.ts`, and untrack/exclude `prisma/data/stations.csv` from git and Docker (`T13`).
