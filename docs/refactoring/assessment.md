# Architecture Assessment & Technical Debt Inventory

Comprehensive architectural review of **Antenna** (`v0.1.2`, commit `b93a706`), grounded exclusively in verified source code inspection and static command output (`pnpm test`, `pnpm knip`, `pnpm exec tsc --noEmit`).

---

## 1. Executive Summary

Antenna is a lean, well-scoped full-stack TanStack Start + Prisma 7 + PostgreSQL application (34 hand-written source files, 1 database model, 2 page routes, 1 public REST endpoint) with **zero circular imports** and a cohesive visual design system.

However, rapid iterative feature growth has introduced **concrete correctness bugs, security/validation gaps, inconsistent layering, zero automated test coverage, and broken static type checking**:

- **Correctness defects** in production query logic (`getRandomStations` negative `skip` crash on small datasets; `getStationsPaginated` backwards `before` pagination off-by-one slice bug; player volume sync bug on `<audio>` mount).
- **Security & reliability gaps**: no-op `.inputValidator` on `createServerFn` endpoints allowing unbounded `pageSize` DoS, raw `e.message` database error leakage to clients, missing `try/catch` in `GET /api/radio/stations`, and unvalidated external URL schemes rendered into `<a href>`.
- **Zero verification safety net**: `0` test files (`passWithNoTests: true` in `vite.config.ts`), `tsc --noEmit` currently fails (`TS5102: baseUrl removed` in TS `7.0.2`) and is omitted from CI, and no linter/formatter is configured.
- **Architectural drift**: mixed server/client concerns in `playerContext.tsx`, bypassed repository/service layers in `about.tsx` and `api/radio/stations.ts`, client-only waterfall fetching on `/` instead of SSR loaders + URL search params, and API contract mismatches between live code and `ApiDocs.tsx` / `README.md`.
- **Database & operational bottlenecks**: unindexed `ILIKE '%query%'` sequential scans over ~62k stations, uncached `COUNT(*)` / `DISTINCT country` queries, `nitro-nightly@latest` dependency, and a 12 MB CSV + `devDependencies` shipped inside the production Docker image.

---

## 2. Prioritized Technical Debt Inventory

Severity scale: **P0 (Critical — bug, security, or broken gate)** · **P1 (High — architecture, reliability, or perf bottleneck)** · **P2 (Medium — maintainability, UX, or DX friction)** · **P3 (Low — cleanup & polish)**.

| ID | Priority | Category | Finding & Evidence | Impact |
|---|---|---|---|---|
| **TD-01** | **P0** | Security / Reliability | **Unvalidated server function inputs**: `src/lib/services/stations.ts:27` and `src/lib/playerContext.tsx:17,21` use no-op identity `.inputValidator((data) => data)`. | Clients can pass `pageSize: 1000000` to `fetchStations` (DoS / OOM) or malformed types. |
| **TD-02** | **P0** | Correctness | **Negative `skip` crash in `getRandomStations()`**: `src/lib/repositories/stations.ts:26` computes `Math.floor(Math.random() * (count - take))`. | Throws Prisma runtime error whenever DB has `< take` rows (empty DB, seeded dev subset, or integration tests). |
| **TD-03** | **P0** | Correctness | **Backwards pagination off-by-one bug (`before`)**: `src/lib/repositories/stations.ts:85-91` reverses `pageSize + 1` rows then slices `(0, pageSize)`, dropping the item closest to `beforeId` and returning the extra lookahead item. | Corrupts `prevPage` navigation in `GET /api/radio/stations`. |
| **TD-04** | **P0** | Tooling / Quality | **Zero tests & broken `tsc --noEmit` omitted from CI**: `vite.config.ts:12-14` sets `passWithNoTests: true`; `pnpm exec tsc --noEmit` fails with `TS5102` on `tsconfig.json:7` (`baseUrl` removed in TS 7); `.github/workflows/ci.yml` never runs `tsc`. | Regressions and type errors can merge silently to `main`. |
| **TD-05** | **P0** | Security / Reliability | **Raw error leakage & unhandled API errors**: `src/lib/services/stations.ts:60-63` returns raw `e.message` (can expose Prisma/Postgres internals); `src/routes/api/radio/stations.ts:69` has no `try/catch` for invalid/missing cursors or DB failures. | Information disclosure and unhandled HTTP 500 crashes on stale/forged cursors. |
| **TD-06** | **P0** | Security | **Unvalidated external URL schemes**: `station.homepageUrl` is rendered directly into `<a href>` (`src/routes/index.tsx:359`, `src/components/Player.tsx:103`). | A `javascript:` or `data:` URI in imported station data causes stored XSS on click. |
| **TD-07** | **P1** | Contract Drift | **Public REST API vs documentation mismatch**: Live endpoint is `/api/radio/stations` returning `pagination.prevPage` and accepting `before`; `README.md:95,130` & `docs/updating-dependencies.md:45` document `/api/radios/stations`; `ApiDocs.tsx:83,93` & `README.md:130,139` document `pagination.previousPage` with `?cursor=` and omit `before` & `countryCode`. | Breaks external API integrators following the official docs. |
| **TD-08** | **P1** | Performance | **Unindexed `ILIKE '%query%'` search**: `src/lib/repositories/stations.ts:74` uses `contains` + `mode: 'insensitive'`, which cannot use the B-tree index `@@index([name])` (`prisma/schema.prisma:26`). | Full sequential table scan across 62k+ rows on every search keystroke batch. |
| **TD-09** | **P1** | Architecture | **Inconsistent server/client & data layer boundaries**: `about.tsx:4` and `services/stations.ts:2` import `db` directly; `playerContext.tsx:2-3` mixes React Context with `createServerFn` + repository imports; `api/radio/stations.ts:3,13` bypasses service layer and imports `../../../../generated/prisma/...`. | Duplicated queries, hard-to-test UI contexts, brittle imports. |
| **TD-10** | **P1** | Architecture / UX | **No SSR loader or URL state on `/`**: `src/routes/index.tsx` fetches 3 RPCs inside `useEffect`; search lives in ephemeral `SearchContext` and country in local `useState`. | Blank/loading SSR HTML, 3-request client waterfall, non-shareable URLs, searching from `/about` silently does nothing visible. |
| **TD-11** | **P1** | Performance | **Uncached full-table metadata queries & expensive `OFFSET` sampling**: `fetchCountries`, `fetchStationCount`, and `getRandomStations` (`COUNT(*)` + `OFFSET`) run uncached on every page load; no `pg.Pool` tuning in `src/lib/db.ts`. | Unnecessary DB load and latency, especially under serverless/Supabase connection constraints. |
| **TD-12** | **P1** | Maintainability | **Monolithic `src/routes/index.tsx` (395 LOC)**: Combines data fetching, stale-request tracking, preselection, horizontal scroll math (missing resize listener), broken-logo tracking, inline SVG arrows, avatar fallback, card UI, and grid layout. | High cognitive load and merge conflict surface; untestable sub-behaviors. |
| **TD-13** | **P1** | Audio / Correctness | **Audio player bugs & split audio engines**: `Player.tsx:18-22` never reapplies `volume` when `<audio>` mounts after `currentStation` transitions `null -> Station`; `Player.tsx:74` lacks `onError` logo fallback; `InlinePlayer.tsx:28` permanently disables button after any error; `playStation`/`playRequestTick` in `playerContext.tsx:27,51-56` is dead code; `playNext`/`playPrev` lack error handling and ignore active filters. *(Superseded: single sticky `Player` + live `playStation` / `playRequestId`; see AD-5.)* | Broken volume sync, broken logo icons, unrecoverable inline preview errors, confusing prev/next jumps. |
| **TD-14** | **P1** | Dependencies | **Unstable `nitro-nightly@latest` & pnpm drift**: `package.json:29` uses `npm:nitro-nightly@latest`; no `packageManager` field (CI uses pnpm 9, local uses pnpm 10.33.0); `@tanstack/react-devtools` in `dependencies` and rendered unconditionally in `Root.tsx`. | Risk of surprise runtime regressions and larger production bundles. |
| **TD-15** | **P2** | Domain Modeling | **Duplicated types & conflicting constants**: `Station` manually redefined in `playerContext.tsx:5-14` (missing `countryCode`), causing `as Station` casts (`index.tsx:64`, `playerContext.tsx:64,80`); `SortField`/`Order` duplicated; page sizes split across `20`, `32`, `100` in 3 files. | Type drift between Prisma schema, REST API, and UI. |
| **TD-16** | **P2** | Operations / Infra | **Broken seed workflow & bloated Docker image**: `Makefile` & `README.md` reference missing gitignored `./populate.sh`; `Makefile:34` runs `prisma migrate dev --name init` on reset; 12 MB `prisma/data/stations.csv` is tracked in git and copied into `Dockerfile` runner alongside all `devDependencies` (`node_modules`). | Non-reproducible local setup and oversized production container image. |
| **TD-17** | **P2** | UX / Hydration | **Mobile navigation & hydration/CSS defects**: `Header.tsx:55-70` hides `Home`/`About` on `< sm` viewports (no mobile way to reach `/about`); `StationCountCard.tsx:14` uses locale-dependent `toLocaleString()` (hydration mismatch risk); `ApiDocs.tsx:104` has invalid class `tracking-widestOn`; `AboutFooter.tsx:4` freezes `CURRENT_YEAR` at module load. | Mobile users cannot discover `/about`; potential React hydration warnings. |
| **TD-18** | **P3** | Hygiene | **Stale boilerplate & config warnings**: `public/manifest.json` ("Create TanStack App Sample") & `public/logo/site.webmanifest` ("MyWebSite") unused/broken; `vite.config.ts:19` unused `@sentry/` external; `knip.json` emits 7 config hints & references `knip@5` schema; inconsistent indentation/semicolons; `docs/updating-dependencies.md:30-31` duplicate `pnpm install` instead of `pnpm test`. | Noise and developer confusion. |

---

## 3. Detailed Evidence by Dimension

### 3.1 Architecture & Layering
- **Direct DB access in route**: `src/routes/about.tsx:4,14-19` imports `db` directly for `db.radioStation.count()`, duplicating `fetchStationCount` in `src/lib/services/stations.ts:12-14`.
- **Half-applied repository pattern**: `src/lib/services/stations.ts:2,12-24` queries `db.radioStation.count()` and `db.radioStation.findMany({ distinct: ['country'] })` directly, while delegating pagination and random selection to `@/lib/repositories/stations`.
- **Client Context owning server RPCs**: `src/lib/playerContext.tsx:2-3,16-22` imports `getNextStation` and `getPreviousStation` from `@/lib/repositories/stations` inside a React Context module.
- **UI directory misclassification**: `src/components/ui/Root.tsx` and `src/components/ui/Header.tsx` couple directly to app contexts, routing, and devtools, whereas `src/components/Player.tsx` and `src/components/InlinePlayer.tsx` sit outside both `ui/` and `features/`.

### 3.2 Correctness & Edge Cases
- **`getRandomStations` (`src/lib/repositories/stations.ts:24-32`)**:
  ```ts
  const count = await db.radioStation.count()
  const randomSkip = Math.floor(Math.random() * (count - take))
  ```
  When `count < take` (e.g., `count = 0` or `count = 10` with `take = 32`), `randomSkip` is negative and Prisma rejects the query. Also returns `take` contiguous rows rather than uniform samples and includes rows where `streamUrl` is `null`.
- **`getStationsPaginated` backwards paging (`src/lib/repositories/stations.ts:85-94`)**:
  ```ts
  const orderedItems = isBackwards ? [...items].reverse() : items
  const hasMore = isBackwards ? orderedItems.length > 0 : orderedItems.length > pageSize
  const hasPrev = isBackwards ? orderedItems.length > pageSize : cursorId !== undefined
  return { items: orderedItems.slice(0, pageSize), hasMore, hasPrev }
  ```
  When `isBackwards` is `true` and `orderedItems.length === pageSize + 1`, the extra lookahead record sits at index `0` after `.reverse()`. Slicing `(0, pageSize)` keeps the lookahead item and drops `orderedItems[pageSize]` (the record immediately preceding `beforeId`). It must slice `(orderedItems.length - pageSize)` (or `slice(1)` when `hasPrev` is true).
- **`Player` volume desync (`src/components/Player.tsx:18-22, 38, 67`)**:
  `Player` returns `null` until `currentStation` is non-null, so `<audio ref={audioRef}>` does not exist on initial mount. The volume `useEffect` only depends on `[volume]`, so when `<audio>` first mounts, `el.volume` remains `1.0` even though UI state displays `80%`.
- **Dead `playStation` API (`src/lib/playerContext.tsx:27, 51-56`)**:
  `playStation` increments `playRequestTick`, watched by `Player.tsx:25-29`, but no component calls `playStation` (`index.tsx` only calls `setCurrentStation`).
- **Missing resize listener (`src/routes/index.tsx:118-134`)**:
  `updateScrollButtons` only runs on `countries` load and `onScroll`; resizing the viewport does not recompute `canScrollLeft`/`canScrollRight`.

### 3.3 Security & Input Validation
- **Server function DoS vector (`src/lib/services/stations.ts:26-32`)**:
  `.inputValidator((data: FetchStationsInput) => data)` performs zero runtime checking; `pageSize` is not clamped to `[1, MAX_PAGE_SIZE]`.
- **Cursor validation (`src/lib/pagination.ts:6`, `src/routes/api/radio/stations.ts:51-67`)**:
  `atob(cursor)` accepts non-UUID strings and arbitrary byte sequences, which are forwarded straight into Prisma `cursor: { id }`. Because `GET` has no `try/catch`, non-existent or invalid IDs can throw unhandled 500s.
- **Protocol injection risk (`src/routes/index.tsx:359`, `src/components/Player.tsx:103`)**:
  `homepageUrl` is rendered without verifying `http:` or `https:` protocol.
- **Public API posture**: No `Cache-Control`, no explicit CORS headers (despite encouraging programmatic consumption in `ApiDocs.tsx`), no security headers, and no rate limiting.

### 3.4 Performance & Database
- **Query plan on search**: `prisma/schema.prisma:26` defines a standard B-tree index `@@index([name])`. PostgreSQL cannot use a B-tree index for `ILIKE '%term%'` generated by Prisma `{ contains: query, mode: 'insensitive' }`.
- **Uncached catalog aggregates**: `COUNT(*)` and `SELECT DISTINCT country` execute on every `/` load (and `COUNT(*)` again on `/about`).
- **Large `OFFSET` scan**: `getRandomStations` performs `COUNT(*)` followed by `OFFSET randomSkip` (up to ~62,000 rows skipped per home page load).
- **Connection pool**: `src/lib/db.ts:6-8` instantiates `new PrismaPg({ connectionString })` with default pool settings — unconfigured for serverless (Netlify) vs persistent server (Docker) connection budgets.

### 3.5 Testing & Tooling Verification Results
Executed on `2026-11-28` against clean `main` (`b93a706`):
- `pnpm test`: **PASS (0 tests)** — `No test files found, exiting with code 0` (`passWithNoTests: true`).
- `pnpm knip`: **PASS with 7 configuration hints** (`src/routeTree.gen.ts`, `generated/**`, `wget`, `src/router.tsx`, `prisma.config.ts`, `.prisma`, `.css`).
- `pnpm exec tsc --noEmit`: **FAIL (1 error)** — `tsconfig.json:7:5 - error TS5102: Option 'baseUrl' has been removed.` (Not executed by `.github/workflows/ci.yml`).
