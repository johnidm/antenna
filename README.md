# Antenna - Radio Station Directory

## Getting Started

### 1. Start the database

Spin up the local PostgreSQL container (defaults: user `postgres`, password `postgres`, db `antenna` on port `5432`):

```bash
docker compose up -d db
```

Override any credential via environment variables if needed:

```bash
POSTGRES_USER=myuser POSTGRES_PASSWORD=secret POSTGRES_DB=mydb docker compose up -d db
```

### 2. Install dependencies and apply database migrations

```bash
pnpm install --frozen-lockfile
pnpm exec prisma migrate deploy
```

### 3. Seed with sample station data

Seed the database with the bundled sample fixture (`prisma/fixtures/sample-stations.csv`):

```bash
pnpm db:seed
```

To import a full Radio Browser CSV dataset out-of-band (kept outside git and Docker):

```bash
SEED_CSV_PATH=/path/to/stations.csv pnpm db:seed
```

### 4. Start the dev server

```bash
pnpm dev
```

---

## Running the application locally (production)

Start the full stack (PostgreSQL + app) with a single command:

```bash
docker compose up -d
```

Then seed the database with station data:

```bash
pnpm db:seed
```

The app will be available at `http://localhost:3000`.

---

## Resetting the database

```bash
docker compose down -v   # removes the volume
docker compose up -d db
pnpm exec prisma migrate deploy
pnpm db:seed
```

---

## Environment Variables

Copy `.env.example` to `.env` for local development. Only `DATABASE_URL` is required; all other variables are optional.

| Variable | Required | Default | Description |
|---|---|---|---|
| `DATABASE_URL` | **Yes** | — | PostgreSQL connection string for the runtime (`PrismaPg`), Prisma migrations, and seeding |
| `PG_POOL_MAX` | No | `10` (`3` on Netlify) | Maximum `pg.Pool` connections |
| `PG_IDLE_TIMEOUT_MS` | No | `30000` | Idle `pg.Pool` client timeout (ms) |
| `PG_CONN_TIMEOUT_MS` | No | `10000` | `pg.Pool` connection timeout (ms) |
| `SEED_CSV_PATH` | No | `prisma/fixtures/sample-stations.csv` | Custom CSV path for `pnpm db:seed` (overridden by a positional CLI arg) |
| `NITRO_PRESET` | No | `node-server` (`netlify` if `NETLIFY` is set) | Nitro build target preset |
| `NETLIFY` | No | — | Auto-set by Netlify; selects the `netlify` Nitro preset and defaults `PG_POOL_MAX` to `3` |
| `NODE_ENV` | No | `production` (Docker) | Caches the Prisma singleton on `globalThis` when not `production` |
| `POSTGRES_USER` | No | `postgres` | PostgreSQL user for `compose.yml` |
| `POSTGRES_PASSWORD` | No | `postgres` | PostgreSQL password for `compose.yml` |
| `POSTGRES_DB` | No | `antenna` | PostgreSQL database name for `compose.yml` |
| `PORT` | No | `3000` | Host port mapped to container port `3000` in `compose.yml` |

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
