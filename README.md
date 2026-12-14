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

## References

AI agent skills used while building Antenna:

- [Marketing Skills](https://marketing-skills.com/) — Marketing, SEO, and growth skills for AI agents
- [johnidm/skills](https://github.com/johnidm/skills) — Developer workflow skills (code review, audits, commits, PRs)
- [AI Hero — Improve Codebase Architecture](https://www.aihero.dev/skills-improve-codebase-architecture) — Codebase architecture and module-deepening skill
