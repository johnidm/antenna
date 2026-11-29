# Dependencies & Integrations

Inventory of runtime dependencies, development tooling, external services, and build/deployment integrations as verified on `refactor/architecture-modernization`.

---

## 1. Dependency Pinning & Package Manager Policy

- **Pinning**: `.npmrc` sets `save-exact=true`; all dependencies in `package.json` are pinned to exact versions (including `nitro` at `3.0.261103-rc`, replacing `npm:nitro-nightly@latest`).
- **Node.js & pnpm**: Node.js `24+` (`Dockerfile`, `netlify.toml`, `.github/workflows/ci.yml`) and `"packageManager": "pnpm@10.33.0"` in `package.json` (read automatically by Corepack in Docker and `pnpm/action-setup@v4` in CI).
- **Local Prisma CLI**: Always invoke `pnpm exec prisma ...` rather than `pnpx prisma` (under pnpm 10, `pnpx` downloads the latest registry major instead of using local `prisma@7.9.1`).

---

## 2. Production Dependencies (`package.json`)

| Package | Version | Role |
|---|---|---|
| `react`, `react-dom` | `19.2.8` | UI rendering & SSR |
| `@tanstack/react-start` | `1.168.34` | Full-stack SSR framework, `createServerFn` RPCs, and server response headers |
| `@tanstack/react-router` | `1.170.18` | File-based type-safe routing, `validateSearch`, SSR loaders |
| `@tanstack/router-plugin` | `1.168.23` | Route tree generation plugin (`src/routeTree.gen.ts`) |
| `@tanstack/react-devtools`, `@tanstack/react-router-devtools` | `0.10.9`, `1.167.0` | Dev-only router devtools (gated with `import.meta.env.DEV` and stripped by `@tanstack/devtools-vite`) |
| `nitro` | `3.0.261103-rc` | Server runtime & dual deployment adapter (`node-server` & `netlify`) |
| `@prisma/client`, `@prisma/adapter-pg` | `7.9.1` | Prisma 7 runtime and PostgreSQL driver adapter |
| `pg` | `8.22.0` | PostgreSQL client & pool (used by `src/server/db.ts` and `prisma/seed.ts`) |
| `tailwindcss`, `@tailwindcss/vite` | `4.3.3` | Utility CSS v4 + Vite integration |
| `lucide-react` | `1.28.0` | UI iconography across layout, filter bar, player, cards, and about page |
| `boring-avatars` | `2.0.4` | Deterministic SVG fallback avatars in `StationAvatar` |

---

## 3. Development Dependencies (`package.json`)

| Package | Version | Role |
|---|---|---|
| `vite`, `@vitejs/plugin-react` | `8.2.0`, `6.0.5` | Dev server, bundler, React JSX transform |
| `typescript` | `7.0.2` | Strict type-checking via `pnpm typecheck` (`tsc --noEmit`, enforced in CI) |
| `@biomejs/biome` | `2.6.9` | Linting and code formatting (`biome.json`, `pnpm lint` / `pnpm format`, enforced in CI) |
| `vitest`, `jsdom` | `4.1.10`, `30.0.1` | Unit and React DOM testing (`vitest.config.ts`, enforced in CI with non-empty suite) |
| `knip` | `6.31.0` | Dead code, unused export, and dependency check (`knip.json`, enforced in CI) |
| `prisma` | `7.9.1` | Schema validation, client generation (`postinstall`), and migrations (`migrate deploy`) |
| `@tanstack/devtools-vite` | `0.8.3` | Vite plugin stripping devtools from production builds |
| `dotenv` | `17.4.2` | `.env` loading in `prisma.config.ts` and `prisma/seed.ts` |
| `@types/node`, `@types/pg`, `@types/react`, `@types/react-dom` | `26.1.2`, `8.20.2`, `19.2.18`, `19.2.4` | TypeScript ambient declarations |

---

## 4. External Services & Runtime Integrations

| Integration | Where Used | Security & Performance Controls |
|---|---|---|
| **PostgreSQL 15** | `src/server/db.ts`, `prisma/seed.ts`, `prisma.config.ts` | Explicit `DATABASE_URL` validation; env-tunable `pg.Pool` (`PG_POOL_MAX` defaults to `3` on Netlify, `10` on Docker/Node); `pg_trgm` GIN index on `name`; `TABLESAMPLE SYSTEM (5)` for fast discovery. |
| **Third-party Radio Streams** | `Player.tsx`, `InlinePlayer.tsx` | Client-direct `<audio preload="none">`; `InlinePlayer` retries cleanly on transient errors; `audioRegistry` enforces one active stream. |
| **Third-party Station Logos** | `StationAvatar.tsx` (used in `StationCard` & `Player`) | `onError` fallback to `boring-avatars` (cards) or station monogram (bottom player). |
| **Third-party Station Homepages** | `StationCard.tsx`, `Player.tsx` | Guarded by `toSafeHttpUrl()` (`http:`/`https:` only) with `rel="noopener noreferrer"`. |
| **Catalog Dataset Seeding** | `prisma/seed.ts`, `prisma/fixtures/sample-stations.csv` | Small 36-station sample fixture tracked for dev/tests; large CSVs (`prisma/data/`) untracked from git and excluded from Docker, importable via `SEED_CSV_PATH`. |

---

## 5. Build, CI/CD & Hosting Integrations

| Integration | Config File | Behavior |
|---|---|---|
| **GitHub Actions CI** | `.github/workflows/ci.yml` | Runs `pnpm install --frozen-lockfile`, `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm knip`, and `pnpm build` on `main` pushes and PRs. |
| **Release Please** | `.github/workflows/release-please.yml`, `release-please-config.json` | Triggered after `CI` succeeds on `main`; automates `CHANGELOG.md`, version bumps, and GitHub Releases. |
| **Docker / Compose** | `Dockerfile`, `compose.yml`, `entrypoint.sh`, `.dockerignore` | 4-stage Node 24 build targeting Nitro `node-server`; slim runner copies only `.output/`, schema, migrations, and isolated `prisma` + `dotenv` CLI deps (excluding `prisma/data/`, `prisma/fixtures/`, and test/build devDeps). |
| **Netlify** | `netlify.toml`, `vite.config.ts` | Switches Nitro preset to `netlify` when `NETLIFY` is set; uses HTTP `Cache-Control` headers for edge caching and smaller default `pg.Pool` (`max: 3`). |
