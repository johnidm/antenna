# Antenna

Free, open-source web app for discovering and streaming 30,000+ live radio stations from 200+ countries — no account required. Live at **[antenna.show](https://antenna.show)**.

[![Antenna Demo](./antenna-intro.gif)](https://www.youtube.com/watch?v=SkscdY7H10s)

## Highlights

- Search and filter stations by name, country, language, or genre
- Interactive world globe, country directory, station profiles, and daily discovery pick
- Local favorites, listening history, and live now-playing metadata
- Bundled read-only SQLite catalog — no external database or environment variables required
- Public, unauthenticated JSON REST API

**Stack:** TanStack Start (React 19 SSR), Tailwind CSS v4, Drizzle ORM (`node:sqlite`), Vite, Nitro (Docker & Netlify).

## Getting Started

Requires **Node.js 24+** and **pnpm** (or Docker). See [`.env.example`](./.env.example) for optional overrides.

```bash
pnpm install --frozen-lockfile
pnpm dev
```

Or run the production container with Docker Compose:

```bash
docker compose up -d --build
```

The app runs at `http://localhost:3000`.

### Scripts

```bash
pnpm typecheck   # TypeScript type-check
pnpm lint        # Biome lint and format check
pnpm test        # Vitest test suite
pnpm build       # Production build
pnpm db:studio   # Inspect bundled SQLite catalog
```

See [`AGENTS.md`](./AGENTS.md) for architecture details and catalog migration workflows. Releases are automated with [Release Please](https://github.com/googleapis/release-please) using [Conventional Commits](https://www.conventionalcommits.org/).

## REST API

Public JSON API at `https://antenna.show` (interactive docs at [antenna.show/about](https://antenna.show/about)).

### `GET /api/radio/stations`

Returns a cursor-paginated list of radio stations (`400` on invalid cursor).

| Parameter | Type | Default | Description |
|---|---|---|---|
| `pageSize` | number | `20` | Items per page (`1`–`100`) |
| `cursor` | string | — | Next page cursor from `pagination.nextCursor` |
| `before` | string | — | Previous page cursor from `pagination.prevPage` |
| `q` | string | — | Case-insensitive search by name, country, language, or tag |
| `sortBy` | `name` \| `country` | `name` | Sort field |
| `order` | `asc` \| `desc` | `asc` | Sort direction |
| `country` | string | — | Exact country name |
| `language` | string | — | Exact language |
| `tag` | string | — | Stations containing this tag |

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
    "nextPage": "https://antenna.show/api/radio/stations?pageSize=20&cursor=MDE4ZWRj...",
    "prevPage": "https://antenna.show/api/radio/stations?pageSize=20&before=MDAwMDAw...",
    "hasMore": true,
    "pageSize": 20
  }
}
```

```bash
curl "https://antenna.show/api/radio/stations?q=rock&pageSize=10"
curl "https://antenna.show/api/radio/stations?country=Germany&tag=jazz&cursor=<nextCursor>"
```

### `GET /api/radio/random`

Returns a single random playable station as `{ "data": Station }` (`Cache-Control: no-store`, `404` when no station matches). Supports optional `country`, `language`, and `tag` query parameters.

```bash
curl "https://antenna.show/api/radio/random?tag=jazz&country=Brazil"
```
