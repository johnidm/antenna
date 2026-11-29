# Module Boundaries

This document maps the **implemented module boundaries and enforced dependency rules** across `src/` after completing the architecture modernization roadmap (`T1`–`T14`).

---

## 1. Module Inventory

| Layer / Directory | Files | Responsibility |
|---|---|---|
| **Domain (Isomorphic)** (`src/domain/`) | `station.ts`, `pagination.ts` (+ unit tests) | Canonical `Station` DTO, `SortField`, `Order`, `InvalidCursorError`, page size constants (`20`/`32`/`100`), strict base64 cursor codec, page URL builders, input validators, and `toSafeHttpUrl()`. Zero React, TanStack, or Prisma runtime imports. |
| **Server Infrastructure** (`src/server/db.ts`) | `db.ts` | Lazy Prisma 7 + `PrismaPg` singleton (`getDb()`) with `DATABASE_URL` validation and env-tunable `pg.Pool` limits. **Server-only.** |
| **Repositories** (`src/server/repositories/`) | `stations.repo.ts` (+ unit tests) | All Prisma / PostgreSQL queries (`countStations`, `listDistinctCountries`, `getRandomStations`, `getStationsPaginated`). **Sole importer of `src/server/db.ts`.** |
| **Services** (`src/server/services/`) | `stations.service.ts` (+ unit tests) | Station business logic (discovery vs paginated listing, safe error mapping) shared by UI RPCs and REST API. |
| **Server Functions** (`src/server/functions/`) | `stations.fn.ts` | TanStack Start `createServerFn` RPC boundaries with runtime input validation. Cache headers live on REST handlers / route `headers()`, not here (loader calls would stamp SSR HTML). |
| **HTTP API Handlers** (`src/server/handlers/`) | `stations.api.ts` (+ unit tests) | HTTP parsing, validation, response serialization, and headers for `GET /api/radio/stations`. |
| **Routes** (`src/routes/`, `src/router.tsx`) | `router.tsx`, `__root.tsx`, `index.tsx`, `about.tsx`, `api/radio/stations.ts` | Thin route adapters: URL search validation, SSR loaders, and feature view composition. |
| **Stations Feature** (`src/features/stations/`) | `search.ts` (+ test), `components/{CountryFilterBar,StationAvatar,StationCard,StationGrid}.tsx` | Station discovery UI and URL search param parsing. |
| **Player Feature** (`src/features/player/`) | `context/PlayerContext.tsx` (+ test), `hooks/{useAudio,audioRegistry}.ts` (+ test), `components/{Player,InlinePlayer}.tsx` (+ test) | Persistent bottom player with filtered queue navigation, independent card preview player, and HTML5 `<audio>` lifecycle/exclusion hooks. |
| **About Feature** (`src/features/about/components/`) | `AboutHero`, `StationCountCard`, `AboutBio`, `BuyMeCoffeeCard`, `ConnectSection`, `InspirationSection`, `InspirationItem`, `ApiDocs`, `AboutFooter` | Presentational sections for `/about`. |
| **Layout Shell** (`src/components/layout/`) | `RootDocument.tsx`, `Header.tsx` | HTML shell, theme initialization, `PlayerProvider`, router-backed search header, mobile nav, and DEV-gated Devtools. |
| **UI Primitives** (`src/components/ui/`) | `BrandIcons.tsx`, `Equalizer.tsx`, `ExternalCard.tsx`, `NotFound.tsx` | Stateless, context-free presentational UI primitives. |
| **Static Config** (`src/config/`) | `links.ts`, `meta.ts` | Static outbound links and default OpenGraph/Twitter head metadata. |

---

## 2. Implemented Dependency Graph

```mermaid
flowchart TB
    subgraph Routes["src/routes (Thin Adapters)"]
        RootRoute["__root.tsx"]
        IndexRoute["index.tsx"]
        AboutRoute["about.tsx"]
        ApiRoute["api/radio/stations.ts"]
    end

    subgraph LayoutUI["src/components"]
        Layout["layout/{RootDocument,Header}"]
        UI["ui/{BrandIcons,Equalizer,ExternalCard,NotFound}"]
    end

    subgraph Features["src/features"]
        Stations["stations/{search,components/*}"]
        Player["player/{context,hooks,components}/*"]
        About["about/components/*"]
    end

    subgraph Domain["src/domain & src/config"]
        Dom["domain/{station,pagination}"]
        Cfg["config/{links,meta}"]
    end

    subgraph Server["src/server (Server-Only)"]
        ServerFns["functions/stations.fn.ts"]
        ApiHandler["handlers/stations.api.ts"]
        Service["services/stations.service.ts"]
        Repo["repositories/stations.repo.ts"]
        Db["db.ts"]
    end

    PrismaGen["generated/prisma/*"]

    RootRoute --> Layout
    RootRoute --> UI
    RootRoute --> Cfg
    Layout --> Player

    IndexRoute --> Stations
    IndexRoute --> Player
    IndexRoute --> ServerFns
    IndexRoute --> Dom

    AboutRoute --> About
    AboutRoute --> Service

    Stations --> Player
    Stations --> Dom
    Player --> ServerFns
    Player --> Stations
    Player --> UI
    Player --> Dom
    About --> UI
    About --> Cfg

    ApiRoute --> ApiHandler
    ApiHandler --> Service
    ApiHandler --> Dom

    ServerFns --> Service
    ServerFns --> Dom
    Service --> Repo
    Service --> Dom
    Repo --> Db
    Repo --> Dom
    Db --> PrismaGen
```

Zero circular imports exist across the codebase, and `src/lib/` has been fully retired.

---

## 3. Enforced Boundary Rules

1. **`src/domain/*`** imports nothing outside `src/domain/*` (pure isomorphic TypeScript).
2. **`src/server/repositories/*`** is the **only** layer permitted to import `src/server/db.ts`.
3. **`src/server/db.ts`** is the **only** file permitted to import `generated/prisma/*`.
4. **Client UI (`src/features/*`, `src/components/*`)** never imports `src/server/db.ts`, `src/server/repositories/*`, `src/server/services/*`, or `src/server/handlers/*` — only `createServerFn` RPCs from `src/server/functions/*`.
5. **`src/components/ui/*`** stays free of app contexts, router search state, and server functions.
6. **All internal imports** inside `src/` use the `@/*` path alias (`#/*` has been removed).
