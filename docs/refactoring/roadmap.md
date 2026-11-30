# Incremental Refactoring Roadmap

Prioritized, incremental migration plan to evolve **Antenna** from its current state (`v0.1.2`) to the [Target Architecture](target-architecture.md). Each task is scoped to a single, reviewable pull request that preserves existing business behavior and can be executed independently by an engineer or AI coding agent.

---

## Wave Overview & Dependency Graph

```mermaid
flowchart LR
    subgraph W1["Wave 1: Guardrails & Critical Fixes"]
        T1["T1: TS7, CI Gates & Tooling"]
        T2["T2: Vitest Harness & Baseline Tests"]
        T3["T3: Fix Repository Pagination & Random Bugs"]
        T4["T4: Runtime Validation, Safe Errors & URL Guard"]
    end

    subgraph W2["Wave 2: Domain & Server Consolidation"]
        T5["T5: Canonical src/domain Module"]
        T6["T6: Consolidate src/server Layer"]
        T7["T7: API Contract, Headers & Docs Alignment"]
    end

    subgraph W3["Wave 3: Frontend Modularization & UX"]
        T8["T8: Decompose Stations UI & Layout"]
        T9["T9: URL Search Params & SSR Loader on /"]
        T10["T10: Harden Audio & Player Architecture"]
        T11["T11: Mobile Nav, Hydration & Web Manifest Fixes"]
    end

    subgraph W4["Wave 4: Performance & Operations"]
        T12["T12: PostgreSQL pg_trgm Index, Sampling & Caching"]
        T13["T13: Reproducible Seeding & Slim Docker Build"]
        T14["T14: Stabilize Nitro, Add Linter/Formatter & Cleanup"]
    end

    T1 --> T2
    T2 --> T3
    T2 --> T4
    T3 --> T5
    T4 --> T5
    T5 --> T6
    T6 --> T7
    T6 --> T8
    T8 --> T9
    T9 --> T10
    T8 --> T11
    T6 --> T12
    T1 --> T13
    T1 --> T14
```

### Priority Summary Matrix

| Task | Wave | Priority | Complexity | Regression Risk | Primary Impact |
|---|---|---|---|---|---|
| **T1** | Wave 1 | P0 | Low | Low | Restores working `tsc --noEmit` and adds typecheck gate to CI |
| **T2** | Wave 1 | P0 | Low | Low | Establishes automated test baseline (replaces 0-test CI) |
| **T3** | Wave 1 | P0 | Medium | Medium | Fixes production crash (`getRandomStations`) & backwards paging bug |
| **T4** | Wave 1 | P0 | Medium | Low | Closes DoS (`pageSize`), error leakage, 500s, and `href` XSS vectors |
| **T5** | Wave 2 | P1 | Low | Low | Single source of truth for `Station`, `SortField`, `Order`, pagination |
| **T6** | Wave 2 | P1 | Medium | Medium | Enforces strict server/client boundary under `src/server/` |
| **T7** | Wave 2 | P1 | Low | Low | Exposes `q` text search, fixes REST API docs drift, headers & errors |
| **T8** | Wave 3 | P1 | Medium | Low | Breaks up 395-line `index.tsx` and separates `layout/` from `ui/` |
| **T9** | Wave 3 | P1 | Medium | Medium | Restores SSR on `/`, shareable filter URLs, cross-route search |
| **T10** | Wave 3 | P1 | Medium | Medium | Filtered queue Next/Prev, separate inline preview, volume & logo fixes |
| **T11** | Wave 3 | P2 | Low | Low | Mobile `/about` nav, hydration safety, dev-only Devtools, manifests |
| **T12** | Wave 4 | P1 | Medium | Medium | Eliminates 62k-row seq scans (`pg_trgm`) & uncached aggregates |
| **T13** | Wave 4 | P2 | Medium | Low | Small sample seed fixture, untrack/exclude `stations.csv`, slim Docker |
| **T14** | Wave 4 | P2 | Medium | Medium | Replaces `nitro-nightly`, adds Biome/ESLint, verifies Docker + Netlify |

---

## Wave 1: Guardrails & Critical Reliability Fixes

### T1 — Fix TypeScript 7 Config, Add CI Typecheck Gate & Align Package Tooling
- **Objective**: Restore a green `tsc --noEmit`, enforce type-checking in CI, eliminate pnpm version drift, and clean Knip warnings.
- **Current problem**:
  - `tsconfig.json:7` sets `"baseUrl": "."`, which fails under TypeScript `7.0.2` (`TS5102: Option 'baseUrl' has been removed`).
  - `.github/workflows/ci.yml` never runs `tsc --noEmit`.
  - `package.json` lacks a `"packageManager"` field and `"typecheck"` script; CI uses `pnpm@9` while local uses `pnpm@10.x`.
  - `knip.json` references `knip@5/schema.json` (while `knip` is `6.31.0`) and emits 7 configuration hints.
- **Proposed solution**:
  - Remove `"baseUrl": "."` from `tsconfig.json` and fix any surfaced TypeScript errors without changing behavior.
  - Add `"typecheck": "tsc --noEmit"` to `package.json` scripts and `"packageManager": "pnpm@<aligned-version>"`.
  - Add `pnpm typecheck` step to `.github/workflows/ci.yml` and align CI pnpm setup with `packageManager`.
  - Clean redundant entries/ignores in `knip.json` and update `$schema` to v6.
- **Affected modules and files**: `tsconfig.json`, `package.json`, `.github/workflows/ci.yml`, `knip.json`, `Makefile`.
- **Dependencies on other tasks**: None.
- **Implementation complexity**: Low.
- **Regression risk**: Low.
- **Testing requirements**: Run `pnpm typecheck`, `pnpm knip`, `pnpm test`, and `pnpm build` locally and verify CI passes.
- **Acceptance criteria**:
  - `pnpm typecheck` exits `0` with zero errors.
  - `pnpm knip` exits `0` with zero issues and zero configuration hints.
  - `.github/workflows/ci.yml` runs `pnpm typecheck` on every PR and push to `main`.

---

### T2 — Establish Vitest Test Harness & Baseline Unit Tests
- **Objective**: Replace the 0-test baseline with deterministic unit tests for existing pure logic and enforce non-empty test runs in CI.
- **Current problem**: `vitest` (`4.1.10`) and `jsdom` (`30.0.1`) are installed, but `0` test files exist and `vite.config.ts:12-14` sets `passWithNoTests: true`, allowing CI to pass without executing any assertions.
- **Proposed solution**:
  - Create baseline unit tests for existing pure modules:
    - `src/lib/pagination.test.ts` (cursor encode/decode, `buildNextPageUrl`, `buildPrevPageUrl` parameter preservation & `before`/`cursor` mutual exclusion).
    - `src/lib/audioRegistry.test.ts` (`claim` pauses previous active element, ignores already-paused/same element, `release` clears active only for matching element).
  - Remove `passWithNoTests: true` from `vite.config.ts` so empty test suites fail CI.
- **Affected modules and files**: `vite.config.ts`, `src/lib/pagination.test.ts`, `src/lib/audioRegistry.test.ts`.
- **Dependencies on other tasks**: T1.
- **Implementation complexity**: Low.
- **Regression risk**: Low.
- **Testing requirements**: `pnpm test` runs and passes all newly added unit tests; `pnpm typecheck && pnpm knip && pnpm build` pass.
- **Acceptance criteria**:
  - `vite.config.ts` no longer sets `passWithNoTests: true`.
  - `pnpm test` executes and passes baseline tests for `pagination` and `audioRegistry`.

---

### T3 — Fix Repository Correctness Bugs (`getRandomStations` & Backwards Pagination)
- **Objective**: Fix two verified database query bugs in `src/lib/repositories/stations.ts` while preserving public API contracts.
- **Current problem**:
  - `getRandomStations(take)` (`src/lib/repositories/stations.ts:24-32`) computes `Math.floor(Math.random() * (count - take))`, throwing a Prisma error whenever `count < take`.
  - `getStationsPaginated()` (`src/lib/repositories/stations.ts:85-94`) reverses `pageSize + 1` rows on `beforeId` queries and slices `(0, pageSize)`, dropping the record closest to `beforeId` and returning the extra lookahead record.
  - Non-existent cursor IDs passed to Prisma `cursor: { id }` are unhandled.
- **Proposed solution**:
  - Guard `getRandomStations`: if `count === 0` return `[]`; clamp `maxSkip = Math.max(0, count - take)` so `randomSkip` is always `>= 0`.
  - Fix backwards slicing in `getStationsPaginated`: when `isBackwards` is `true`, compute `hasPrev = items.length > pageSize`, slice the lookahead row off **before** reversing (`const pageItems = (hasPrev ? items.slice(0, pageSize) : items).reverse()`), and derive `hasMore` accurately.
  - Handle non-existent cursor IDs gracefully (return empty page or typed `InvalidCursorError` caught by callers).
- **Affected modules and files**: `src/lib/repositories/stations.ts`, `src/lib/repositories/stations.test.ts`.
- **Dependencies on other tasks**: T2.
- **Implementation complexity**: Medium.
- **Regression risk**: Medium (touches core query pagination logic used by both UI and REST API).
- **Testing requirements**:
  - Unit tests verifying forward and backward pagination slicing across sizes `0`, `< pageSize`, `=== pageSize`, and `pageSize + 1`.
  - Unit/integration tests verifying `getRandomStations` with `count = 0`, `count = 5 < take`, and `count = 100 > take`.
  - Manual or integration verification of `nextPage` → `prevPage` round-trip returning identical items.
- **Acceptance criteria**:
  - `getRandomStations(32)` never throws when `count < 32` (returns all available rows, or `[]` when empty).
  - Traversing `page 1 -> nextPage (page 2) -> prevPage` returns the exact items of page 1 with `hasPrev: false` and `hasMore: true`.

---

### T4 — Add Runtime Input Validation, Safe Error Handling & External URL Guard
- **Objective**: Close security and DoS vulnerabilities across `createServerFn` endpoints, the REST API handler, and external link rendering.
- **Current problem**:
  - `src/lib/services/stations.ts:27` and `src/lib/playerContext.tsx:17,21` use no-op `.inputValidator((data) => data)`, allowing unbounded `pageSize` (DoS) or invalid argument types.
  - `src/lib/services/stations.ts:60-63` returns raw `e.message` (leaking Prisma/Postgres details to clients).
  - `src/routes/api/radio/stations.ts:69` has no `try/catch`, returning unhandled 500s on DB or cursor errors.
  - `src/lib/pagination.ts:6` (`decodeCursor`) accepts arbitrary non-UUID strings.
  - `homepageUrl` (`src/routes/index.tsx:359`, `src/components/Player.tsx:103`) is rendered directly into `<a href>` without protocol validation (`javascript:` XSS vector).
- **Proposed solution**:
  - Implement strict runtime validators for `fetchStations` (clamp `pageSize` to `[1, MAX_PAGE_SIZE]`, validate string types & max query length) and `fetchNextStation`/`fetchPreviousStation` (validate non-empty UUID/string `id`).
  - Log full server errors with `console.error` and return generic safe error messages (`'Failed to load stations'`, `'Internal server error'`) to clients.
  - Wrap `GET /api/radio/stations` execution in `try/catch`, returning structured JSON (`400` for invalid cursor, `500` for unexpected errors).
  - Validate decoded cursor format (non-empty expected ID format) in `decodeCursor`.
  - Add a pure `toSafeHttpUrl(url: string | null): string | null` helper allowing only `http:` and `https:` protocols, and use it wherever `homepageUrl` is rendered.
- **Affected modules and files**: `src/lib/services/stations.ts`, `src/lib/playerContext.tsx`, `src/lib/pagination.ts`, `src/routes/api/radio/stations.ts`, `src/routes/index.tsx`, `src/components/Player.tsx`, plus new unit tests.
- **Dependencies on other tasks**: T2.
- **Implementation complexity**: Medium.
- **Regression risk**: Low.
- **Testing requirements**:
  - Unit tests for `pageSize` clamping (`-5`, `0`, `NaN`, `999999`), malformed cursor rejection, error sanitization (verifying raw DB error string is never exposed), and `toSafeHttpUrl` (`http://`, `https://`, `javascript:alert(1)`, `data:text/html,...`, malformed URLs).
- **Acceptance criteria**:
  - No server function uses an identity `(data) => data` validator.
  - `fetchStations({ data: { pageSize: 10000 } })` clamps to `<= 100`.
  - Database errors never expose raw Prisma/PostgreSQL messages in HTTP/RPC responses.
  - `javascript:` or non-HTTP(S) `homepageUrl` values are never rendered as `<a href>`.

---

## Wave 2: Canonical Domain & Server Layer Consolidation

### T5 — Introduce Canonical `src/domain/` Module
- **Objective**: Establish a single, isomorphic source of truth for station domain types, pagination constants/helpers, and URL sanitization, eliminating type duplication and unsafe casts.
- **Current problem**:
  - `Station` is defined inside `src/lib/playerContext.tsx:5-14` and omits `countryCode`, forcing `as Station` / `as Station[]` casts in `src/routes/index.tsx:64` and `src/lib/playerContext.tsx:64,80`.
  - `SortField` and `Order` are duplicated in `src/routes/api/radio/stations.ts:15-19` and `src/lib/repositories/stations.ts:3-4`.
  - Pagination constants are split across `src/lib/pagination.ts` (`20`, `100`), `src/lib/constants/pagination.ts` (`32`), and inline `20` literals.
  - `src/routes/api/radio/stations.ts:13` reaches 4 levels up into `../../../../generated/prisma/models/RadioStation.js`.
- **Proposed solution**:
  - Create `src/domain/station.ts` exporting canonical `Station` (including `countryCode: string | null`), `SORT_FIELDS`, `ORDER_VALUES`, `SortField`, `Order`, `StationQuery`, and `toSafeHttpUrl`.
  - Move and consolidate `src/lib/pagination.ts` + `src/lib/constants/pagination.ts` into `src/domain/pagination.ts` (`API_DEFAULT_PAGE_SIZE = 20`, `UI_PAGE_SIZE = 32`, `MAX_PAGE_SIZE = 100`, cursor helpers, URL builders, `PaginatedResponse<T>`).
  - Replace all duplicate definitions and `as Station` casts across routes, contexts, services, and repositories.
- **Affected modules and files**: `src/domain/station.ts` (new), `src/domain/pagination.ts` (new), `src/lib/pagination.ts` (removed), `src/lib/constants/pagination.ts` (removed), `src/lib/playerContext.tsx`, `src/lib/repositories/stations.ts`, `src/lib/services/stations.ts`, `src/routes/index.tsx`, `src/routes/api/radio/stations.ts`.
- **Dependencies on other tasks**: T3, T4.
- **Implementation complexity**: Low.
- **Regression risk**: Low.
- **Testing requirements**: Move pagination/URL unit tests alongside `src/domain/*.test.ts`; run `pnpm typecheck && pnpm test && pnpm knip && pnpm build`.
- **Acceptance criteria**:
  - Zero `as Station` or `as Station[]` type assertions remain in `src/`.
  - `src/domain/` has zero imports from `react`, `@tanstack/*`, or `generated/prisma/*`.
  - `src/routes/api/radio/stations.ts` no longer imports from `generated/prisma/*`.

---

### T6 — Consolidate Server Data Access Under `src/server/`
- **Objective**: Establish a strict server-only layer (`db.ts`, `repositories/stations.repo.ts`, `services/stations.service.ts`, `functions/stations.fn.ts`) and remove all direct `db` / repository imports from routes and client contexts.
- **Current problem**:
  - `src/routes/about.tsx:4,16` imports `db` directly (duplicating `fetchStationCount`).
  - `src/lib/services/stations.ts:2,12-24` bypasses the repository for `count` and `countries`.
  - `src/lib/playerContext.tsx:2-3,16-22` defines `createServerFn` wrappers and imports `@/lib/repositories/stations` inside a React Context file.
  - `src/routes/api/radio/stations.ts:3` bypasses the service layer and calls the repository directly.
  - `src/lib/db.ts` lacks `DATABASE_URL` validation and configurable `pg.Pool` options.
- **Proposed solution**:
  - Create `src/server/db.ts` with explicit `DATABASE_URL` validation (clear startup error if missing) and configurable `pg.Pool` limits via env vars (`PG_POOL_MAX`, `PG_IDLE_TIMEOUT_MS`, `PG_CONN_TIMEOUT_MS`).
  - Move repository to `src/server/repositories/stations.repo.ts` and add `countStations()` and `listDistinctCountries()` so **100% of Prisma queries** live in one place.
  - Create `src/server/services/stations.service.ts` providing pure business methods (`listStationsForUi`, `listStationsForApi`, `getStationCount`, `getCountries`, `getAdjacentStation`) backed by `stations.repo.ts`.
  - Create `src/server/functions/stations.fn.ts` housing all `createServerFn` RPC wrappers (`fetchStations`, `fetchCountries`, `fetchStationCount`, `fetchNextStation`, `fetchPreviousStation`).
  - Update `about.tsx`, `index.tsx`, `playerContext.tsx`, and `api/radio/stations.ts` to consume `src/server/functions/stations.fn.ts` or `src/server/services/stations.service.ts`.
- **Affected modules and files**: `src/server/db.ts`, `src/server/repositories/stations.repo.ts`, `src/server/services/stations.service.ts`, `src/server/functions/stations.fn.ts` (new); `src/lib/db.ts`, `src/lib/repositories/stations.ts`, `src/lib/services/stations.ts` (removed); `src/routes/about.tsx`, `src/routes/index.tsx`, `src/routes/api/radio/stations.ts`, `src/lib/playerContext.tsx`.
- **Dependencies on other tasks**: T5.
- **Implementation complexity**: Medium.
- **Regression risk**: Medium (touches all server entry points and TanStack Start RPC bundling).
- **Testing requirements**:
  - Unit tests for `stations.service.ts` with mocked repository.
  - Full `pnpm build` verification confirming no server-only modules leak into the client bundle.
  - Smoke test `/`, `/about`, `GET /api/radio/stations`, and player Next/Prev in `pnpm dev`.
- **Acceptance criteria**:
  - `src/server/repositories/stations.repo.ts` is the sole importer of `src/server/db.ts`.
  - `src/lib/playerContext.tsx` and `src/routes/about.tsx` contain zero `db` or repository imports.
  - `pnpm typecheck && pnpm test && pnpm knip && pnpm build` all pass.

---

### T7 — Align Public REST API Contract, Expose Text Search (`q`), Headers & Docs
- **Objective**: Eliminate contradictions between `GET /api/radio/stations` and its documentation, expose optional text search (`q`), and harden HTTP response headers.
- **Current problem**:
  - `README.md:95,129,146` and `docs/updating-dependencies.md:45` document `/api/radios/stations` (404s) instead of `/api/radio/stations`.
  - `src/components/features/ApiDocs.tsx:83,93` and `README.md:130,139` document `pagination.previousPage` with `?cursor=...`, while the live API returns `pagination.prevPage` with `?before=...`.
  - `before` query param and `countryCode` field are undocumented, and `q` text search is not yet exposed on the public API (even though `getStationsPaginated` already supports `query`).
  - `GET /api/radio/stations` sets no `Cache-Control` or CORS headers.
- **Proposed solution**:
  - Preserve the live JSON contract (`prevPage`, `before`, `/api/radio/stations`) for backward compatibility.
  - Accept optional `q` query parameter on `GET /api/radio/stations` (trimmed, bounded to a reasonable max length e.g. `200` chars) and pass it as `query` into `stations.service.ts` (`nextPage`/`prevPage` URL builders automatically preserve `q`).
  - Add explicit `Cache-Control` (`public, max-age=60, s-maxage=300, stale-while-revalidate=600` — compatible with both Netlify CDN and reverse-proxied Docker) and explicit CORS (`Access-Control-Allow-Origin: *` for read-only `GET`) headers.
  - Update `ApiDocs.tsx`, `README.md`, and `docs/updating-dependencies.md` to accurately document `/api/radio/stations`, `q`, `before`, `prevPage`, `countryCode`, and error response format (`400`).
- **Affected modules and files**: `src/routes/api/radio/stations.ts`, `src/server/services/stations.service.ts`, `src/components/features/ApiDocs.tsx`, `README.md`, `docs/updating-dependencies.md`.
- **Dependencies on other tasks**: T6 (pair with T12 `pg_trgm` index before heavy public `q` traffic).
- **Implementation complexity**: Low.
- **Regression risk**: Low.
- **Testing requirements**: Add API route handler unit tests asserting response JSON keys (`data`, `pagination.prevPage`, `nextPage`, `nextCursor`, `hasMore`, `pageSize`), `q` filtering & preservation in `nextPage`/`prevPage`, status `400` on invalid cursor/before, and expected HTTP headers.
- **Acceptance criteria**:
  - `GET /api/radio/stations?q=rock` filters stations case-insensitively by name and preserves `q` in `pagination.nextPage` and `pagination.prevPage`.
  - Every endpoint path, query param, and JSON response field in `ApiDocs.tsx` and `README.md` matches the tested output of `GET /api/radio/stations`.
  - Automated handler tests lock the public response contract against future drift.

---

## Wave 3: Frontend Modularization, SSR & Audio Hardening

### T8 — Decompose `src/routes/index.tsx` & Organize Feature/Layout Modules
- **Objective**: Break up the 395-line `StationsPage` monolith and separate application shell components from reusable UI primitives.
- **Current problem**:
  - `src/routes/index.tsx` mixes data fetching, scroll arrow math (missing `ResizeObserver` on viewport resize), inline raw chevron SVGs (despite `lucide-react`), broken-logo state, avatar rendering, card UI, and grid pagination in one 395-line file.
  - `src/components/ui/Root.tsx` and `src/components/ui/Header.tsx` sit in `ui/` despite coupling to app contexts, router links, and `Player`.
  - `src/routes/__root.tsx` and `Root.tsx` use inconsistent relative imports instead of `@/*`.
- **Proposed solution**:
  - Extract `src/features/stations/components/`:
    - `CountryFilterBar.tsx` (uses `ChevronLeft`/`ChevronRight` from `lucide-react` + `ResizeObserver` to update scroll buttons on resize).
    - `StationAvatar.tsx` (reusable across cards and `Player`, owns broken-logo `onError` state with `boring-avatars` / monogram fallback).
    - `StationCard.tsx` (accessible card; later: profile stretched link + Play → `playStation`).
    - `StationGrid.tsx` (loading, error+retry, empty, grid, and "See more" button).
  - Move `Root.tsx` → `src/components/layout/RootDocument.tsx` and `Header.tsx` → `src/components/layout/Header.tsx`; move `ExternalCard.tsx` → `src/components/ui/ExternalCard.tsx`; group About sections under `src/features/about/components/`; move `src/lib/constants/` → `src/config/`.
  - Standardize all internal imports to `@/*` and remove the `#/*` alias from `tsconfig.json` and `package.json`.
- **Affected modules and files**: `src/routes/index.tsx`, `src/routes/__root.tsx`, `src/routes/about.tsx`, `src/features/stations/**`, `src/features/about/**`, `src/components/layout/**`, `src/components/ui/**`, `src/config/**`, `tsconfig.json`, `package.json`.
- **Dependencies on other tasks**: T6.
- **Implementation complexity**: Medium.
- **Regression risk**: Low (pure structural refactor preserving behavior and styling).
- **Testing requirements**: Component unit tests (Vitest + `jsdom`) for `StationAvatar` (logo fallback on `error`), `StationCard` (keyboard `Enter`/`Space` selection, safe homepage link), and `CountryFilterBar` (toggle active country); visual smoke test in `pnpm dev`.
- **Acceptance criteria**:
  - `src/routes/index.tsx` is `< 150` lines and delegates presentation to `src/features/stations/components/*`.
  - `src/components/ui/*` has zero imports from contexts, server functions, or feature modules.
  - Zero `#/*` or deep relative intra-`src/` imports remain.

---

### T9 — Migrate `/` Discovery to URL Search Params (`validateSearch`) + SSR Route `loader`
- **Objective**: Enable true SSR initial rendering on `/`, make search and country filters bookmarkable/shareable, and fix search submission from `/about`.
- **Current problem**:
  - `src/routes/index.tsx` has no route `loader`, rendering a blank `"Loading stations..."` HTML shell on SSR and issuing a 3-request client waterfall (`fetchCountries`, `fetchStationCount`, `fetchStations`) in `useEffect`.
  - `SearchContext` holds search text in ephemeral React state; submitting search from `/about` does not navigate to `/`, and reloading `/` loses both `query` and `activeCountry`.
- **Proposed solution**:
  - Add `validateSearch` on `src/routes/index.tsx` supporting `{ q?: string; country?: string }`.
  - Add `loaderDeps` (`({ search }) => ({ q: search.q, country: search.country })`) and a route `loader` that fetches `countries`, `totalStations`, and the initial page of stations in parallel (`Promise.all`) on the server.
  - Replace `SearchContext` (`src/lib/searchContext.tsx`) with router-integrated search state in `Header.tsx`: typing debounces (`400ms`) a `navigate({ to: '/', search: (prev) => ({ ...prev, q: value || undefined }), replace: true })`, and submitting from `/about` immediately navigates to `/?q=...`.
  - Keep incremental `"See more"` appended pages in local state on `StationsPage`, resetting automatically when `loaderData` (from `q`/`country` change) updates.
- **Affected modules and files**: `src/routes/index.tsx`, `src/components/layout/Header.tsx`, `src/components/layout/RootDocument.tsx`, `src/lib/searchContext.tsx` (removed).
- **Dependencies on other tasks**: T8.
- **Implementation complexity**: Medium.
- **Regression risk**: Medium (changes navigation & hydration flow on primary route).
- **Testing requirements**:
  - Unit test `validateSearch` parsing/sanitization.
  - Verify SSR HTML of `GET /`, `GET /?q=rock`, and `GET /?country=Brazil` contains rendered station cards before client JS executes.
  - Verify typing in search from `/about` navigates cleanly to `/?q=...`, and browser back/forward restores filters.
- **Acceptance criteria**:
  - `curl http://localhost:3000/` returns SSR HTML containing initial stations, country pills, and station count (not `"Loading stations..."`).
  - Reloading `/?country=Brazil&q=rock` preserves both filters.
  - Submitting search while on `/about` navigates to `/?q=<term>` and displays matching results.

---

### T10 — Harden Audio, Separate Inline Preview & Filtered Queue Player Navigation (`src/features/player/`)
> **Later update:** Card-level `InlinePlayer` / `Equalizer` / `audioRegistry` were removed. Playback is a single sticky `Player` driven by `playStation` / `playRequestId` (silent `setCurrentStation` for home preselect). See AD-5 in `target-architecture.md`.
- **Objective**: Consolidate audio playback modules under `src/features/player/`, fix verified audio/player defects, keep `InlinePlayer` as a separate preview, and switch bottom `Player` Previous/Next to step through the user's current filtered/searched station list.
- **Current problem**:
  - `Player.tsx:18-22` only syncs `el.volume` when `[volume]` changes; when `<audio>` mounts after `currentStation` transitions `null -> Station`, browser volume starts at `1.0` instead of `0.8` (and mute state can desync).
  - `Player.tsx:73-85` renders `<img src={currentStation.logoUrl}>` without an `onError` fallback.
  - `InlinePlayer.tsx:28` disables the play button (`disabled={error !== null}`) permanently after any transient stream error, with no retry mechanism.
  - `playStation` / `playRequestTick` in `playerContext.tsx:27,51-56` and `Player.tsx:25-29` is unused dead code.
  - `playPrev` / `playNext` in `playerContext.tsx:58-88` query global DB `id` order via `getPreviousStation`/`getNextStation`, ignoring the user's active search query, country filter, or discovery list, and lack error handling.
- **Proposed solution**:
  - Move `Player.tsx`, `InlinePlayer.tsx`, `playerContext.tsx`, `useAudio.ts`, and `audioRegistry.ts` into `src/features/player/`.
  - Keep `InlinePlayer` as an independent preview `<audio>` element coordinated with `Player` through `audioRegistry.ts`; remove dead `playStation` / `playRequestTick` code.
  - Replace global `fetchNextStation`/`fetchPreviousStation` RPCs in `PlayerContext` with a **filtered playable queue**:
    - `StationsPage` registers its current playable list (`items.filter((s) => !!s.streamUrl)`) and active filter context (`{ query, country, hasMore }`) into `PlayerContext` (`setQueue`).
    - `playPrev` / `playNext` step cleanly through the queue in-memory (preserving playback navigation even after navigating to `/about`).
    - When `playNext` reaches the end of the loaded queue while `hasMore` is `true` (filtered/search mode), fetch the next page via `fetchStations` with the active `{ query, country, cursorId }`, append playable stations to the queue, and advance (with `try/catch` error handling).
    - Retire unused `getNextStation`/`getPreviousStation` and `fetchNextStation`/`fetchPreviousStation`.
  - Sync `el.volume` and `el.muted` inside `useAudio` / `Player` whenever `src` or `currentStation` mounts/changes.
  - Reuse `StationAvatar` (from T8) inside `Player.tsx` so broken logos fall back cleanly.
  - Allow clicking `InlinePlayer` when `error !== null` to retry `play()` (clear error and reconnect stream).
- **Affected modules and files**: `src/features/player/**`, `src/lib/playerContext.tsx` (moved), `src/lib/useAudio.ts` (moved), `src/lib/audioRegistry.ts` (moved), `src/components/Player.tsx` (moved), `src/components/InlinePlayer.tsx` (moved), `src/components/layout/RootDocument.tsx`, `src/routes/index.tsx`, `src/features/stations/components/StationCard.tsx`, `src/server/functions/stations.fn.ts`, `src/server/services/stations.service.ts`, `src/server/repositories/stations.repo.ts`.
- **Dependencies on other tasks**: T6, T8, T9.
- **Implementation complexity**: Medium.
- **Regression risk**: Medium (browser autoplay policies, `<audio>` event ordering, and queue continuation across pages).
- **Testing requirements**:
  - `jsdom` unit tests for `useAudio` (initial mount does not autoplay; subsequent `src` change autoplays when enabled; `play()` clears error and calls `claim`; unmount calls `release`).
  - Unit tests for `PlayerContext` queue navigation (`playPrev`/`playNext` boundaries `atStart`/`atEnd`, filtered queue preservation across route changes, next-page continuation when `hasMore` is `true`, and error recovery).
  - `jsdom` unit tests for `Player` verifying `audio.volume === 0.8` on late `<audio>` mount and `onError` avatar fallback, plus `InlinePlayer` retry after error.
  - Manual cross-browser smoke test (play, pause, mute, volume, prev/next within filtered & searched results, inline preview mutual exclusion).
- **Acceptance criteria**:
  - Clicking `Previous`/`Next` in `Player` steps strictly within the user's active filtered/searched/discovery station list (and fetches the next filtered page when `hasMore` is `true`).
  - `InlinePlayer` previews independently without replacing `currentStation`, pauses the global `Player` via `audioRegistry`, and retries on click after error.
  - Initial `<audio>` element mounts with `el.volume === 0.8` matching slider UI, and broken `logoUrl` renders fallback cleanly.
  - Zero dead `playStation`/`playRequestTick` or unused global `getNextStation`/`getPreviousStation` code remains.

---

### T11 — Fix Mobile Navigation, Hydration Safety, Devtools Gating & Web Manifests
- **Objective**: Resolve remaining UI, SSR hydration, production bundle, and PWA metadata defects.
- **Current problem**:
  - `Header.tsx:55-70` hides `Home` and `About` links below `sm` (`hidden ... sm:inline-flex`), leaving mobile users with no link to `/about`.
  - `StationCountCard.tsx:14` calls `count.toLocaleString()` without an explicit locale (hydration mismatch risk between Node SSR and browser locales).
  - `AboutFooter.tsx:4` computes `CURRENT_YEAR` at module load time.
  - `ApiDocs.tsx:104` has invalid Tailwind class `tracking-widestOn`.
  - `Root.tsx:28-38` renders `<TanStackDevtools>` unconditionally, and devtools packages live in production `dependencies`.
  - `public/manifest.json` ("Create TanStack App Sample") and `public/logo/site.webmanifest` ("MyWebSite") contain stale boilerplate with broken icon paths and are not linked in `__root.tsx`.
- **Proposed solution**:
  - Add compact mobile navigation link/icon to `/about` in `Header.tsx`.
  - Standardize number formatting to `count.toLocaleString('en-US')` (or shared `formatCount` helper) in `StationCountCard.tsx`.
  - Compute current year safely inside `AboutFooter` render (or pass from server loader / static copyright year).
  - Fix `tracking-widestOn` → `tracking-widest` in `ApiDocs.tsx`.
  - Guard `<TanStackDevtools>` behind `import.meta.env.DEV` (and lazy-load or move devtools packages to `devDependencies` if supported by `@tanstack/devtools-vite`).
  - Consolidate to a single accurate `public/site.webmanifest` for Antenna with valid `/logo/*` icon paths and link it (plus favicon links) in `src/routes/__root.tsx`; remove stale `public/manifest.json`.
- **Affected modules and files**: `src/components/layout/Header.tsx`, `src/components/layout/RootDocument.tsx`, `src/features/about/components/StationCountCard.tsx`, `src/features/about/components/AboutFooter.tsx`, `src/features/about/components/ApiDocs.tsx`, `src/routes/__root.tsx`, `public/manifest.json`, `public/logo/site.webmanifest`, `package.json`.
- **Dependencies on other tasks**: T8.
- **Implementation complexity**: Low.
- **Regression risk**: Low.
- **Testing requirements**: Verify mobile viewport (`375px`) navigation to `/about`, verify zero React hydration warnings in dev console, verify production build (`pnpm build`) excludes Devtools UI.
- **Acceptance criteria**:
  - Mobile users can navigate between `/` and `/about`.
  - Zero hydration warnings across `/` and `/about`.
  - Valid Antenna web manifest and favicons resolve with HTTP 200.

---

## Wave 4: Database Performance, Operations & Dependency Hygiene

### T12 — Optimize PostgreSQL Search Indexing, Random Discovery & Metadata Caching
- **Objective**: Eliminate full-table sequential scans on search and high-offset scans on discovery, and cache slowly changing catalog aggregates.
- **Current problem**:
  - `name: { contains: query, mode: 'insensitive' }` executes `ILIKE '%query%'`, bypassing `@@index([name])` and scanning all 62k+ rows.
  - `getRandomStations` runs `COUNT(*)` + `OFFSET randomSkip` (scanning up to ~62k rows) and returns contiguous rows including unplayable (`streamUrl IS NULL`) stations.
  - `fetchCountries()` (`SELECT DISTINCT country`) and `fetchStationCount()` (`SELECT COUNT(*)`) execute uncached on every page load.
- **Proposed solution**:
  - Add a Prisma SQL migration enabling `pg_trgm` (`CREATE EXTENSION IF NOT EXISTS pg_trgm;`) and creating a GIN trigram index:
    `CREATE INDEX CONCURRENTLY` / `CREATE INDEX "radio_station_name_trgm_idx" ON "radio_station" USING GIN ("name" gin_trgm_ops);`
  - Add a partial index for playable stations or filter `streamUrl: { not: null }` in random discovery; replace `OFFSET randomSkip` with a bounded sampling strategy (e.g., `TABLESAMPLE SYSTEM` with fallback when row count is small, or random UUIDv7 / indexed sampling — verify exact `EXPLAIN ANALYZE` plan on the 62k dataset).
  - Add HTTP `Cache-Control` headers (`s-maxage=300, stale-while-revalidate=600`) for `countries` and `count` metadata responses (plus optional short-TTL server memoization if running single-node Docker).
- **Affected modules and files**: `prisma/migrations/<timestamp>_add_name_trgm_index/migration.sql`, `prisma/schema.prisma`, `src/server/repositories/stations.repo.ts`, `src/server/functions/stations.fn.ts`.
- **Dependencies on other tasks**: T6.
- **Implementation complexity**: Medium.
- **Regression risk**: Medium (requires PostgreSQL `pg_trgm` extension availability in both local Docker and Supabase production — verify in staging before deploying).
- **Testing requirements**:
  - Run `EXPLAIN (ANALYZE, BUFFERS)` before and after on the 62k-row dataset for `ILIKE '%rock%'`, `getRandomStations(32)`, and `DISTINCT country`.
  - Verify `getRandomStations` still works on empty and small (`< 32` rows) databases via integration test.
- **Acceptance criteria**:
  - `EXPLAIN ANALYZE` confirms `Bitmap Index Scan` on `radio_station_name_trgm_idx` instead of `Seq Scan` for `ILIKE '%rock%'`.
  - Random discovery avoids full-table `OFFSET` scans and returns only playable stations (`streamUrl IS NOT NULL`).

---

### T13 — Reproducible Database Seeding & Slim Production Docker Image
- **Objective**: Make local database setup reproducible from a clean clone and reduce production container size and attack surface.
- **Current problem**:
  - `Makefile` and `README.md` reference `./populate.sh`, which is gitignored and missing from the repo.
  - `Makefile:34` (`db-reset`) runs `pnpx prisma migrate dev --name init`, creating duplicate migrations instead of resetting/applying existing migrations.
  - `prisma/data/stations.csv` (12 MB) is tracked in git and copied into the `Dockerfile` runner stage (`COPY --from=builder /app/prisma ./prisma`).
  - `Dockerfile:37` copies the entire `node_modules` directory (including `vitest`, `jsdom`, `typescript`, `vite`, `knip`) into the production runner image.
- **Proposed solution**:
  - Add a tracked, idempotent `prisma/seed.ts` script backed by a small committed sample fixture (`prisma/fixtures/sample-stations.csv` or `.json`, ~30–50 stations covering multiple countries, languages, tags, and playable/unplayable streams for fast dev & CI tests), while also supporting an optional `SEED_CSV_PATH` override for importing a full Radio Browser CSV out-of-band.
  - Untrack the 12 MB `prisma/data/stations.csv` from git (`git rm --cached prisma/data/stations.csv`), add `/prisma/data/` to `.gitignore` and `.dockerignore`, and document full-dataset import steps in `README.md`.
  - Fix `Makefile` `db-reset` to use `pnpx prisma migrate reset --force` (or `docker compose down -v && docker compose up -d db && pnpx prisma migrate deploy && pnpm db:seed`), and remove stale `./populate.sh` references from `Makefile` and `README.md`.
  - Update `Dockerfile` so the runner stage copies only `prisma/migrations` + `prisma/schema.prisma` (excluding `prisma/data/`) and uses pruned production dependencies (`pnpm deploy --prod` or a dedicated migration/runner layout).
- **Affected modules and files**: `prisma/seed.ts` (new), `prisma/fixtures/sample-stations.csv` (new), `prisma/data/stations.csv` (untracked), `.gitignore`, `.dockerignore`, `Makefile`, `Dockerfile`, `README.md`, `package.json`.
- **Dependencies on other tasks**: T1.
- **Implementation complexity**: Medium.
- **Regression risk**: Low (verify `docker compose up --build` end-to-end).
- **Testing requirements**:
  - Clean-slate test: `docker compose down -v && make db-up && make migrate-deploy && make seed` succeeds without any untracked files.
  - Build Docker image and verify `entrypoint.sh` migrates and serves HTTP 200 on `/`, and measure image size reduction.
- **Acceptance criteria**:
  - A fresh clone can boot Postgres, apply migrations, and seed sample stations with documented `make` / `pnpm` commands and zero missing scripts.
  - Production Docker image excludes `prisma/data/stations.csv` and test/build `devDependencies`.

---

### T14 — Stabilize Runtime Dependencies, Add Linter/Formatter & Final Cleanup
- **Objective**: Replace unstable nightly runtime dependencies, enforce consistent code formatting/linting in CI, and remove leftover template artifacts.
- **Current problem**:
  - `package.json:29` depends on `npm:nitro-nightly@latest` (unreleased nightly build).
  - No linter or formatter is configured (mixed 2/4-space indentation, inconsistent semicolons, orphaned `// eslint-disable-next-line` in `src/routes/index.tsx:90`).
  - `vite.config.ts:19` contains unused `rollupConfig: { external: [/^@sentry\//] }`.
  - `@types/node` (`26.1.2`) mismatches Node `24` runtime; build-only plugins (`@tanstack/router-plugin`, `tailwindcss`, `@tailwindcss/vite`) sit in `dependencies` instead of `devDependencies`.
  - `docs/updating-dependencies.md:30-31` repeats `pnpm install` instead of `pnpm test`.
- **Proposed solution**:
  - Pin `nitro` to a stable v3 release once TanStack Start officially supports it (verify SSR, `createServerFn`, `node-server`, and `netlify` presets before merging).
  - Adopt **Biome** (single fast binary for linting + formatting, zero ESLint plugin sprawl) with `pnpm lint` and `pnpm format:check` added to `.github/workflows/ci.yml`.
  - Remove unused Sentry Rollup external from `vite.config.ts`, move build-only plugins to `devDependencies` (verifying `pnpm build` & Netlify build), align `@types/node` to `24.x`, and fix `docs/updating-dependencies.md`.
- **Affected modules and files**: `package.json`, `pnpm-lock.yaml`, `vite.config.ts`, `biome.json` (new), `.github/workflows/ci.yml`, `docs/updating-dependencies.md`, formatted `src/**`.
- **Dependencies on other tasks**: T1 (and ideally after Waves 2–3 to avoid formatting noise mid-refactor).
- **Implementation complexity**: Medium.
- **Regression risk**: Medium (upgrading Nitro requires full SSR + API + Docker/Netlify verification).
- **Testing requirements**: Full CI matrix (`typecheck`, `lint`, `test`, `knip`, `build`), plus smoke test of both `node-server` (`node .output/server/index.mjs`) and `NITRO_PRESET=netlify pnpm build`.
- **Acceptance criteria**:
  - Zero nightly (`*-nightly@latest`) dependencies remain in `package.json`.
  - CI enforces consistent linting and formatting on every PR.
  - Zero stale Sentry/template artifacts remain in build config.
