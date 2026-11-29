# Dependencies & Integrations

Inventory of runtime dependencies, dev tooling, external services, and build/deployment integrations as verified in `package.json`, `pnpm-lock.yaml`, `vite.config.ts`, `Dockerfile`, `compose.yml`, and `.github/workflows/`.

---

## 1. Dependency Pinning & Package Manager Policy

- **Pinning**: `.npmrc` sets `save-exact=true`; all dependencies in `package.json` are exact versions **except** `nitro`, which uses `npm:nitro-nightly@latest` (lockfile-pinned to `nitro-nightly@3.0.1-20260731-205209-52abde8a`).
- **Node.js**: `24+` required (`Dockerfile` uses `node:24-alpine`, `netlify.toml` sets `NODE_VERSION = "24"`, CI uses `node-version: 24`).
- **pnpm version drift**: No `"packageManager"` field is declared in `package.json`. CI installs `pnpm@9` (`.github/workflows/ci.yml:18`), local tooling runs `pnpm@10.33.0`, and `Dockerfile` enables Corepack without pinning a pnpm version.

---

## 2. Production Dependencies (`package.json`)

| Package | Version | Role | Risk / Observations |
|---|---|---|---|
| `react`, `react-dom` | `19.2.8` | UI rendering & SSR | Current React 19 release. |
| `@tanstack/react-start` | `1.168.34` | Full-stack SSR framework & `createServerFn` RPCs | Rapidly evolving v1.x; keep aligned with router & Nitro. |
| `@tanstack/react-router` | `1.170.18` | File-based type-safe routing | Core routing layer. |
| `@tanstack/router-plugin` | `1.168.23` | Route tree generation plugin (`routeTree.gen.ts`) | Build-time plugin placed in `dependencies` (also listed in `knip.json` `ignoreDependencies`). |
| `@tanstack/react-devtools` | `0.10.9` | Devtools host UI | Listed in production `dependencies` and rendered unconditionally in `src/components/ui/Root.tsx:28-38`. |
| `@tanstack/react-router-devtools` | `1.167.0` | Router devtools panel | Listed in production `dependencies` and imported in `Root.tsx`. |
| `nitro` | `npm:nitro-nightly@latest` | Server runtime & deployment adapter (`node-server` / `netlify`) | **High stability risk**: depends on a nightly pre-release build (`3.0.1-20260731...`). Lockfile protects frozen installs, but any update risks breaking changes. |
| `@prisma/client` | `7.9.1` | Prisma 7 runtime support | Used by generated client in `generated/prisma/`. Listed in `knip.json` `ignoreDependencies`. |
| `@prisma/adapter-pg` | `7.9.1` | Prisma 7 PostgreSQL driver adapter | Instantiated in `src/lib/db.ts` without explicit `pg.Pool` tuning. |
| `pg` | `8.22.0` | PostgreSQL wire driver | Underlying driver for `@prisma/adapter-pg`. |
| `tailwindcss`, `@tailwindcss/vite` | `4.3.3` | Utility CSS v4 + Vite integration | Build-time styling packages placed in `dependencies`. |
| `lucide-react` | `1.28.0` | UI iconography | Used across header, player, cards, and about sections (except raw SVG arrows in `src/routes/index.tsx:164,217`). |
| `boring-avatars` | `2.0.4` | Deterministic SVG fallback avatars for stations | Used in `src/routes/index.tsx:312` when `logoUrl` is missing or fails to load. |

---

## 3. Development Dependencies (`package.json`)

| Package | Version | Role | Risk / Observations |
|---|---|---|---|
| `vite` | `8.2.0` | Dev server & bundler | Bundled with `@vitejs/plugin-react` `6.0.5`. |
| `typescript` | `7.0.2` | Type checker | **Broken config compatibility**: TS 7 removed `baseUrl`, causing `pnpm exec tsc --noEmit` to fail on `tsconfig.json:7`. |
| `prisma` | `7.9.1` | Prisma CLI (`generate`, `migrate`) | Run via `postinstall` (`prisma generate`) and `entrypoint.sh` (`prisma migrate deploy`). Because `Dockerfile` copies full `node_modules` into the runner image, all `devDependencies` ship in the container. |
| `vitest` | `4.1.10` | Test runner | Configured with `passWithNoTests: true` in `vite.config.ts:12-14`. **0 tests currently exist.** |
| `jsdom` | `30.0.1` | DOM test environment | Installed but unused (no tests, no `test.environment` configured). |
| `knip` | `6.31.0` | Dead code & dependency analyzer | Runs in CI; `knip.json` references `knip@5/schema.json` and emits 7 configuration hints. |
| `@tanstack/devtools-vite` | `0.8.3` | Vite plugin for TanStack Devtools | Active in `vite.config.ts:16`. |
| `dotenv` | `17.4.2` | `.env` loading | Imported in `prisma.config.ts:3`. |
| `@types/node`, `@types/pg`, `@types/react`, `@types/react-dom` | `26.1.2`, `8.20.2`, `19.2.18`, `19.2.4` | TypeScript ambient types | `@types/node` `26.x` ahead of Node `24` runtime. |

**Missing standard tooling**:
- No linter (ESLint / Biome) — despite an orphaned `// eslint-disable-next-line` comment in `src/routes/index.tsx:90`.
- No code formatter (Prettier / Biome).
- No runtime schema validation library (e.g., Zod / Valibot) — server function inputs currently have no runtime validation.

---

## 4. External Services & Runtime Integrations

| Integration | Where Used | Protocol / Mechanism | Notes & Risks |
|---|---|---|---|
| **PostgreSQL 15** | `src/lib/db.ts`, `prisma.config.ts`, `compose.yml` | TCP via `DATABASE_URL` (`@prisma/adapter-pg`) | Local Docker (`postgres:15-alpine`); Supabase referenced for production. No pool size/timeout tuning or startup env validation. |
| **Third-party Radio Streams** | `Player.tsx`, `InlinePlayer.tsx` (`<audio src={streamUrl}>`) | Client-direct HTTP/HTTPS audio streams | Streams are never proxied by Antenna. Dataset includes plain `http://` URLs (mixed-content failures on HTTPS hosts). Availability is unmonitored. |
| **Third-party Station Logos** | `index.tsx`, `Player.tsx` (`<img src={logoUrl}>`) | Client-direct HTTP/HTTPS image requests | `index.tsx` falls back to `boring-avatars` on `onError`; `Player.tsx` has no fallback. No URL protocol sanitization. |
| **Third-party Station Homepages** | `index.tsx`, `Player.tsx` (`<a href={homepageUrl}>`) | External browser navigation (`rel="noopener noreferrer"`) | No `http:`/`https:` scheme validation before rendering `href`. |
| **Radio Browser API** (offline data source) | `docs/discoveries.md`, `INSIGHTS.md`, gitignored `data/` | Offline one-time JSON download (`de1.api.radio-browser.info`) | Not called at runtime. Dataset snapshot (~62k rows) stored in `prisma/data/stations.csv`. |
| **External Social / Support Links** | `src/lib/constants/links.ts`, `InspirationSection.tsx` | Static outbound links (GitHub, Releases, LinkedIn, BuyMeACoffee, Radio Garden, Radiooooo) | Pure static anchor links. |

---

## 5. Build, CI/CD & Hosting Integrations

| Integration | Config File | Behavior & Gaps |
|---|---|---|
| **GitHub Actions CI** | `.github/workflows/ci.yml` | Runs `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm knip`, `pnpm build` on `main` pushes and PRs. **Missing**: `tsc --noEmit`, linter, PostgreSQL service for integration tests. |
| **Release Please** | `.github/workflows/release-please.yml`, `release-please-config.json`, `.release-please-manifest.json` | Triggered on `workflow_run` completion of `CI` on `main`. Manages `CHANGELOG.md`, `package.json` version bumps, and GitHub Releases. |
| **Docker / Compose** | `Dockerfile`, `compose.yml`, `entrypoint.sh`, `.dockerignore` | Multi-stage Node 24 build targeting Nitro `node-server`. Runner copies full `node_modules` (including devDeps) and `prisma/data/stations.csv` (12 MB). |
| **Netlify** | `netlify.toml`, `vite.config.ts:18` | Switches Nitro preset to `netlify` when `NETLIFY` env var is set; publishes `dist`. Note: `vite.config.ts:19` also keeps a stale `external: [/^@sentry\//]` Rollup rule though Sentry is not installed. |
