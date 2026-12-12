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

### Optional: AI-filled station submissions

The **Submit a Station** dialog can fill itself from pasted text or a station link. It appears only when a model is configured with `AI_MODEL=<provider>:<model-id>` and that provider's credentials:

| Provider | `AI_MODEL` prefix | Variables |
| --- | --- | --- |
| OpenAI | `openai:` | `OPENAI_API_KEY` |
| Anthropic | `anthropic:` | `ANTHROPIC_API_KEY` |
| Google Gemini | `google:` | `GOOGLE_GENERATIVE_AI_API_KEY` |
| Any OpenAI-compatible endpoint (Ollama, OpenRouter, Groq, …) | `compatible:` | `AI_BASE_URL`, optional `AI_API_KEY` |

For example:

```bash
AI_MODEL=anthropic:claude-haiku-5-5 ANTHROPIC_API_KEY=... pnpm dev
```

With `openai:`, `anthropic:` and `google:` the model also searches the web to find details that were not pasted, such as the stream address of a station given only by name. Set `AI_WEB_SEARCH=false` to turn this off. Providers bill web search separately, and some models do not support it (the form is then filled without it). Anthropic requires web search to be enabled in its console. `compatible:` endpoints do not search.

The endpoint is public and has no rate limit: each request is capped, but the number of requests is not. **Set a spending limit on your provider account.**

### Optional: Inspecting the Catalog with Drizzle Kit

```bash
pnpm db:studio      # Inspect src/server/data/stations.sqlite (or STATIONS_DB_PATH)
pnpm db:generate    # Generate SQL migrations from src/server/schema.server.ts into ./drizzle
pnpm db:migrate     # Apply migrations against the configured SQLite catalog path
pnpm db:backfill-slugs  # Fill missing station slugs (run right after db:migrate)
```

`drizzle/<timestamp>_baseline/` is an intentionally empty baseline migration whose `snapshot.json` records the existing catalog schema, so `db:generate` only emits incremental changes. Always run `db:migrate` against a copy of the catalog (`STATIONS_DB_PATH=/path/to/copy.sqlite pnpm db:migrate`). The app never runs migrations at runtime. After migrating (or adding stations), run `db:backfill-slugs` on the same copy: it gives every station without one a unique, human-readable slug (used by `/stations/<slug>` URLs) and keeps existing slugs unchanged so published links never break.

---

## Running the application locally (production)

Build and run the standalone container with Docker Compose:

```bash
docker compose up -d --build
```

The app will be available at `http://localhost:3000`.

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
| `q`        | string   | —        | Case-insensitive substring search by station name, country, language, or tag |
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
      "slug": "arrow-classic-rock",
      "country": "Netherlands",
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

# Search by name, country, language, or tag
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
    "slug": "arrow-classic-rock",
    "country": "Netherlands",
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
