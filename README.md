# Antenna - Radio Station Directory

## Getting Started

Antenna bundles a read-only SQLite radio station catalog (`src/server/data/stations.sqlite`) accessed via Drizzle ORM (`drizzle-orm/node-sqlite`) over Node.js 24's built-in `node:sqlite`. No external database server or environment variables are required.

### 1. Install dependencies

```bash
pnpm install --frozen-lockfile
```

### 2. Start the dev server

```bash
pnpm dev
```

The app will be available at `http://localhost:3000`.

### Optional: Inspecting the Catalog with Drizzle Kit

```bash
pnpm db:studio      # Inspect src/server/data/stations.sqlite (or STATIONS_DB_PATH)
pnpm db:generate    # Generate SQL migrations from src/server/schema.server.ts into ./drizzle
pnpm db:migrate     # Apply migrations against the configured SQLite catalog path
```

`drizzle/<timestamp>_baseline/` is an intentionally empty baseline migration whose `snapshot.json` records the existing catalog schema, so `db:generate` only emits incremental changes. Always run `db:migrate` against a copy of the catalog (`STATIONS_DB_PATH=/path/to/copy.sqlite pnpm db:migrate`). The app never runs migrations at runtime.

### Optional: Checking Radio Stream Health (`streams:check`)

`pnpm streams:check` probes active (`deleted_at IS NULL`) radio station `stream_url` entries in parallel using bounded concurrency. Each request performs a `GET` with a timeout and cancels the response body immediately after headers arrive (so Icecast/Shoutcast servers are checked without downloading audio). Unreachable, timed-out, invalid, or non-2xx stations are soft-deleted by setting `deleted_at` to an ISO-8601 UTC timestamp in batched updates. Pressing `Ctrl+C` cancels in-flight probes and flushes any completed soft-deletes cleanly.

#### Options

| Flag | Default | Description |
|---|---|---|
| `--db <path>` | `STATIONS_DB_PATH` or `src/server/data/stations.sqlite` | SQLite database file to check |
| `--concurrency <n>` | `50` (max `500`) | Maximum concurrent HTTP requests |
| `--timeout <ms>` | `8000` | Per-request timeout in milliseconds |
| `--retries <n>` | `1` | Retries on transient timeout, network, or `5xx` errors (`4xx` is not retried) |
| `--batch-size <n>` | `100` | Number of failed station IDs per database update batch |
| `--limit <n>` | — | Maximum number of active stations to check |
| `--country <name>` | — | Only check stations matching an exact country name |
| `--dry-run` | `false` | Check URLs and print the report without modifying the database |
| `--no-color` | `false` | Disable ANSI color output (also disabled when piped or `NO_COLOR` is set) |
| `-h`, `--help` | — | Print CLI usage and options |

#### Examples

```bash
# Show help and all flags
pnpm streams:check -- --help

# Dry-run on 50 stations without modifying the database
pnpm streams:check -- --limit 50 --concurrency 25 --dry-run

# Check and soft-delete dead streams for a single country
pnpm streams:check -- --country "Brazil" --concurrency 50 --timeout 6000

# Run safely against a copy of the catalog before replacing stations.sqlite
cp src/server/data/stations.sqlite /tmp/stations-copy.sqlite
pnpm streams:check -- --db /tmp/stations-copy.sqlite --concurrency 100 --timeout 5000 --retries 1

# Run a full check against the default catalog (concurrency=50, timeout=8000ms, retries=1)
pnpm streams:check
```

### Optional: Adding a New Station (`stations:add`)

`pnpm stations:add` interactively prompts for a new station's fields (with inline validation), renders a colored preview, and asks for confirmation (`Save this station? [y/N]`) before inserting into `radio_station` (tags are stored as a deduplicated JSON array in the `tags` column).

```bash
# Interactive mode (prompts for each field, then asks to confirm before saving)
pnpm stations:add

# Pre-fill fields via flags (still prints preview and asks for confirmation)
pnpm stations:add -- --name "Rádio Aurora" --stream-url "https://stream.example.com/aurora" --country "Brazil" --country-code BR --tags "jazz, mpb"

# Target a copy of the catalog or view all options
pnpm stations:add -- --db /tmp/stations-copy.sqlite
pnpm stations:add -- --help
```

---

## Running the application locally (production)

Build and run the standalone container with Docker Compose:

```bash
docker compose up -d --build
```

The app will be available at `http://localhost:3000`.

---

## Environment Variables

No environment variables are required. Copy `.env.example` to `.env` if you want to customize optional settings:

| Variable | Required | Default | Description |
|---|---|---|---|
| `STATIONS_DB_PATH` | No | Bundled `stations.sqlite` | Override path to a custom read-only SQLite catalog file |
| `NITRO_PRESET` | No | `node-server` (`netlify` if `NETLIFY` is set) | Nitro build target preset |
| `NETLIFY` | No | — | Auto-set by Netlify; selects the `netlify` Nitro preset |
| `NODE_ENV` | No | `production` (Docker) | Caches the SQLite connection on `globalThis` when not `production` |
| `PORT` | No | `3000` | Host port mapped to container port `3000` in `compose.yml` |
| `GITHUB_TOKEN` | No | — | GitHub token (`Issues: Read and write`) for direct in-app station reports & submissions (falls back to pre-filled GitHub Issue link when unset) |
| `GITHUB_REPORTS_REPO` | No | `johnidm/antenna` | Target `owner/repo` for community station reports & submissions |

---

## Releasing

Releases are automated with [Release Please](https://github.com/googleapis/release-please). Each release bumps the version in `package.json`, creates a git tag (e.g. `v0.1.1`), and publishes a [GitHub Release](https://github.com/johnidm/antenna/releases).

### Conventional commits

Use [Conventional Commits](https://www.conventionalcommits.org/) on PRs merged to `main`:

- `feat:` — new feature (patch bump while below `1.0.0`)
- `fix:` — bug fix (patch bump)
- `build:` — dependency / build-system change (patch bump)
- `feat!:` or `BREAKING CHANGE:` — breaking change (minor bump while below `1.0.0`)
- `chore:`, `docs:`, `refactor:`, `style:`, `ci:` — no version bump unless paired with a releasable change

### Release flow

1. Merge feature/fix PRs to `main` using conventional commit titles.
2. Release Please opens or updates a **Release PR** with the next version, `CHANGELOG.md`, and `package.json` bump.
3. Review and merge the Release PR.
4. Release Please creates the git tag and GitHub Release automatically.

The version shown on the About page comes from `package.json` and updates after the release PR is merged and deployed.

---

## REST API

### `GET /api/radio/stations`

Returns a paginated list of radio stations.

### Query Parameters

| Parameter  | Type     | Default  | Description |
|------------|----------|----------|-------------|
| `pageSize` | number   | `20`     | Items per page (max `100`) |
| `cursor`   | string   | —        | Opaque cursor from a previous response's `pagination.nextCursor` |
| `before`   | string   | —        | Opaque cursor from `pagination.prevPage` to fetch the previous page |
| `q`        | string   | —        | Case-insensitive substring search by station name |
| `sortBy`   | `name` \| `country` | `name` | Field to sort by |
| `order`    | `asc` \| `desc` | `asc` | Sort direction |
| `country`  | string   | —        | Filter by exact country name |
| `language` | string   | —        | Filter by exact language |
| `tag`      | string   | —        | Filter stations that contain this tag |

### Response

```json
{
  "data": [
    {
      "id": "018edc4f-...",
      "name": "Arrow Classic Rock",
      "country": "The Netherlands",
      "countryCode": "NL",
      "language": "dutch",
      "streamUrl": "http://...",
      "homepageUrl": "https://...",
      "logoUrl": "https://...",
      "tags": ["classic rock", "rock"]
    }
  ],
  "pagination": {
    "nextCursor": "MDE4ZWRj...",
    "nextPage": "http://localhost:3000/api/radio/stations?pageSize=20&cursor=MDE4ZWRj...",
    "prevPage": "http://localhost:3000/api/radio/stations?pageSize=20&before=MDAwMDAw...",
    "hasMore": true,
    "pageSize": 20
  }
}
```

- **`nextCursor`** — pass as `cursor` in the next request to fetch the following page; `null` when there are no more results.
- **`nextPage`** — URL to fetch the following page; `null` when there are no more results.
- **`prevPage`** — URL to fetch the previous page (using `before`); `null` when there are no previous results.
- **`hasMore`** — `true` if another page exists.
- **`pageSize`** — effective page size (clamped between `1` and `100`).

Errors return JSON (`{ "error": "..." }`) with HTTP `400` for invalid cursors or `500` on unexpected server failures.

### Examples

```bash
# First page, 10 results sorted by name
curl "http://localhost:3000/api/radio/stations?pageSize=10"

# Search stations by name
curl "http://localhost:3000/api/radio/stations?q=rock"

# Next page using cursor from previous response
curl "http://localhost:3000/api/radio/stations?pageSize=10&cursor=<nextCursor>"

# Filter by country, sorted descending
curl "http://localhost:3000/api/radio/stations?country=Germany&sortBy=name&order=desc"

# Filter by tag
curl "http://localhost:3000/api/radio/stations?tag=jazz"
```

### `GET /api/radio/random`

Returns a single randomly selected playable radio station (`streamUrl` is non-null). Responses include `Access-Control-Allow-Origin: *` and `Cache-Control: no-store`.

#### Query Parameters

| Parameter  | Type   | Default | Description |
|------------|--------|---------|-------------|
| `country`  | string | —       | Filter by exact country name |
| `language` | string | —       | Filter by exact language |
| `tag`      | string | —       | Filter stations that contain this tag |

#### Response

```json
{
  "data": {
    "id": "018edc4f-...",
    "name": "Arrow Classic Rock",
    "country": "The Netherlands",
    "countryCode": "NL",
    "language": "dutch",
    "streamUrl": "http://...",
    "homepageUrl": "https://...",
    "logoUrl": "https://...",
    "tags": ["classic rock", "rock"]
  }
}
```

Errors return JSON (`{ "error": "..." }`) with HTTP `404` when no active playable station matches the requested filters (or the catalog is empty), or `500` on unexpected server failures.

#### Examples

```bash
# Any random playable station
curl "http://localhost:3000/api/radio/random"

# Random jazz station
curl "http://localhost:3000/api/radio/random?tag=jazz"

# Random station from Brazil
curl "http://localhost:3000/api/radio/random?country=Brazil"
```
