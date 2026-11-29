# Module Boundaries

This document maps the **current modules, their responsibilities, their import dependencies, and observed boundary violations** in `src/`. It serves as the baseline for enforcing clean boundaries during refactoring (see [Target Architecture](../refactoring/target-architecture.md)).

---

## 1. Current Module Inventory

| Layer / Directory | Files | Intended Responsibility | Actual Observations |
|---|---|---|---|
| **Routing / Entry** (`src/routes/`, `src/router.tsx`) | `router.tsx`, `__root.tsx`, `index.tsx`, `about.tsx`, `api/radio/stations.ts` | Route definitions, SSR loaders, HTTP endpoint adapters. | `index.tsx` (395 LOC) holds full UI, scroll geometry, logo fallback state, and client data orchestration. `about.tsx` imports `db` directly. `api/radio/stations.ts` imports generated Prisma model types directly. |
| **Services / RPC** (`src/lib/services/`) | `stations.ts` | Server functions (`createServerFn`) callable from client routes/components. | Mixes repository calls (`getRandomStations`, `getStationsPaginated`) with direct `db` queries (`fetchStationCount`, `fetchCountries`). No runtime input validation. |
| **Repositories** (`src/lib/repositories/`) | `stations.ts` | Data access over Prisma `db.radioStation`. | Only covers 4 of 6 DB queries (`count` and `countries` live outside). Imported directly by `playerContext.tsx` and `api/radio/stations.ts`. |
| **Database** (`src/lib/db.ts`) | `db.ts` | Prisma 7 client singleton with `@prisma/adapter-pg`. | Server-only, but lacks connection pool configuration and env validation. |
| **Client State / Audio** (`src/lib/`) | `playerContext.tsx`, `searchContext.tsx`, `useAudio.ts`, `audioRegistry.ts` | React Context state and HTML5 audio playback coordination. | `playerContext.tsx` mixes client React Context with `createServerFn` definitions and repository imports, and defines the canonical client `Station` type (missing `countryCode`). |
| **Pagination & Constants** (`src/lib/pagination.ts`, `src/lib/constants/`) | `pagination.ts`, `constants/pagination.ts`, `constants/links.ts`, `constants/meta.ts` | Shared pagination helpers and static constants. | Split pagination config (`DEFAULT_PAGE_SIZE = 20` vs `PAGE_SIZE = 32` vs inline `20`). |
| **Audio UI Components** (`src/components/`) | `Player.tsx`, `InlinePlayer.tsx` | Sticky global player and card preview player. | Placed directly under `src/components/` rather than grouped with audio state/hooks. |
| **UI Primitives & Shell** (`src/components/ui/`) | `Root.tsx`, `Header.tsx`, `NotFound.tsx`, `Equalizer.tsx`, `BrandIcons.tsx` | Reusable low-level UI elements. | `Root.tsx` and `Header.tsx` are application-level shell/layout components coupled to `SearchProvider`, `PlayerProvider`, `Player`, and Devtools — not generic UI primitives. |
| **Feature Components** (`src/components/features/`) | `AboutHero.tsx`, `AboutBio.tsx`, `AboutFooter.tsx`, `ApiDocs.tsx`, `BuyMeCoffeeCard.tsx`, `ConnectSection.tsx`, `ExternalCard.tsx`, `InspirationItem.tsx`, `InspirationSection.tsx`, `StationCountCard.tsx` | Feature-specific sections (currently exclusively `/about` sections). | All 10 files belong to the About page (`ExternalCard` is a generic link card inside `features/`). Stations page UI is not decomposed into feature components at all. |

---

## 2. Actual Module Dependency Graph

```mermaid
flowchart LR
    subgraph Routes["src/routes"]
        RootRoute["__root.tsx"]
        IndexRoute["index.tsx"]
        AboutRoute["about.tsx"]
        ApiStations["api/radio/stations.ts"]
    end

    subgraph Components["src/components"]
        RootShell["ui/Root.tsx"]
        Header["ui/Header.tsx"]
        Player["Player.tsx"]
        InlinePlayer["InlinePlayer.tsx"]
        AboutFeatures["features/About* & ApiDocs"]
    end

    subgraph ClientLib["src/lib (Client / Shared)"]
        SearchCtx["searchContext.tsx"]
        PlayerCtx["playerContext.tsx\n(Client Context + ServerFn!)"]
        UseAudio["useAudio.ts"]
        AudioReg["audioRegistry.ts"]
        Pagination["pagination.ts"]
    end

    subgraph ServerLib["src/lib (Server)"]
        StationSvc["services/stations.ts"]
        StationRepo["repositories/stations.ts"]
        Db["db.ts"]
    end

    PrismaGen["generated/prisma/*"]

    RootRoute --> RootShell
    RootShell --> Header
    RootShell --> Player
    RootShell --> SearchCtx
    RootShell --> PlayerCtx
    Header --> SearchCtx

    IndexRoute --> StationSvc
    IndexRoute --> PlayerCtx
    IndexRoute --> SearchCtx
    IndexRoute --> InlinePlayer

    Player --> PlayerCtx
    Player --> UseAudio
    InlinePlayer --> UseAudio
    UseAudio --> AudioReg

    AboutRoute --> AboutFeatures
    AboutRoute -. "VIOLATION: direct db" .-> Db

    PlayerCtx -. "VIOLATION: client ctx imports repo" .-> StationRepo

    ApiStations --> Pagination
    ApiStations -. "bypasses service" .-> StationRepo
    ApiStations -. "relative path to generated" .-> PrismaGen

    StationSvc --> StationRepo
    StationSvc -. "VIOLATION: direct db" .-> Db
    StationRepo --> Db
    Db --> PrismaGen
```

No circular imports exist today (verified across all 34 source files), which makes tightening boundaries straightforward.

---

## 3. Observed Boundary Violations

1. **Server/Client Responsibility Mixing (`src/lib/playerContext.tsx`)**
   - Lines `2-3, 16-22` define `createServerFn` handlers and import `getNextStation`/`getPreviousStation` from `@/lib/repositories/stations` inside the same file as `PlayerProvider` and `usePlayer`. While TanStack Start's compiler strips server handler bodies from client bundles, co-locating repository imports inside a React Context module blurs the server/client boundary and makes unit testing `PlayerProvider` harder.
2. **Database Layer Bypass in Routes & Services**
   - `src/routes/about.tsx:4,16` imports `@/lib/db` directly instead of calling a station service/repository function, duplicating `fetchStationCount` (`src/lib/services/stations.ts:12-14`).
   - `src/lib/services/stations.ts:2,12-24` imports `@/lib/db` directly for `fetchStationCount` and `fetchCountries` instead of delegating to `src/lib/repositories/stations.ts`.
3. **Domain Type Ownership & Duplication**
   - `Station` is owned by `src/lib/playerContext.tsx:5-14` rather than a shared domain module, and omits `countryCode`. Consumers (`src/routes/index.tsx:64`, `src/lib/playerContext.tsx:64,80`) rely on `as Station` casts.
   - `SortField` and `Order` are declared independently in `src/routes/api/radio/stations.ts:15-19` and `src/lib/repositories/stations.ts:3-4`.
4. **UI Primitive vs Application Layout Mixing (`src/components/ui/`)**
   - `src/components/ui/Root.tsx` imports `PlayerProvider`, `SearchProvider`, `Header`, `Player`, and `@tanstack/react-devtools`.
   - `src/components/ui/Header.tsx` imports `useSearch` and TanStack Router `Link`.
   - Neither is a reusable presentational primitive; both are app layout shell components.
5. **Inconsistent Import Paths**
   - `src/routes/__root.tsx` and `src/components/ui/Root.tsx` use relative paths (`../`, `../../`) while other modules use `@/*`.
   - `src/routes/api/radio/stations.ts:13` reaches directly into `../../../../generated/prisma/models/RadioStation.js`.

---

## 4. Boundary Rules to Follow Immediately

Even before executing the full refactoring roadmap, all new changes should respect these rules:

- **Only `src/lib/repositories/*`** should issue Prisma queries against `db`.
- **Only `src/lib/services/*`** (or dedicated server function modules) should declare `createServerFn` wrappers.
- **Route files (`src/routes/*`)** should stay thin: parse params/search, call service/server functions, and compose feature components.
- **UI primitives (`src/components/ui/*`)** should remain free of app contexts (`PlayerContext`, `SearchContext`) and server functions.
- **No module inside `src/`** should bypass `@/*` aliases for internal imports.
