# Insights & References

Curated product inspirations, station data sources, API references, and dataset export notes collected for **Antenna**.

---

## Product & UX Inspirations

| Project | Link | Notes |
| --- | --- | --- |
| **Radio Garden** | [radio.garden](https://radio.garden/) · [example station](https://radio.garden/visit/atlantic-ia/_oPWUsYE?hl=pt-BR) | Interactive globe for exploring live radio by geography, with shareable deep links to individual stations. Featured on Antenna's `/about` page. |
| **Radiooooo** | [app.radiooooo.com](https://app.radiooooo.com/) | Musical time machine organized by country and decade; strong reference for playful, low-friction discovery UX. Featured on Antenna's `/about` page. |
| **Globe Radio** | [globeradio.app](https://globeradio.app/) | Global internet radio directory with country, language, and genre browsing. |
| **RadioMC** | [radiomc.vercel.app](https://radiomc.vercel.app/) | Web radio directory and companion Minecraft mod streaming tens of thousands of stations across MP3, AAC, OGG, and M3U8 formats. |

---

## Data Sources & Stream Lists

- **[Radio Browser](https://www.radio-browser.info/)** — Community-maintained open database of internet radio stations. Primary dataset format supported by Antenna's `prisma/seed.ts`.
- **[mikepierce/internet-radio-streams](https://github.com/mikepierce/internet-radio-streams)** — Curated GitHub collection of live internet radio stream URLs.

---

## API & Schema References

Useful third-party specs and payloads for studying station API design, country grouping, and localization labels:

- **[Radio Garden OpenAPI](https://github.com/jonasrmichel/radio-garden-openapi)** — Unofficial OpenAPI specification documenting Radio Garden's search, location, and channel stream endpoints.
- **Globe Radio stations-by-country endpoint** — [`https://globeradio.app/api/get_stations_by_country.php`](https://globeradio.app/api/get_stations_by_country.php) — Reference payload for country-grouped station responses.
- **Globe TV English locales** — [`https://globetv.app/assets/locales/eng.json`](https://globetv.app/assets/locales/eng.json) — Reference JSON dictionary of country and UI localization strings from Globe Radio's companion app.

---

## Exporting Datasets from Radio Browser

Radio Browser runs a distributed pool of community mirrors. You can discover active servers via DNS lookup on `all.api.radio-browser.info` or query a specific mirror (such as `de1.api.radio-browser.info`).

Save large exports outside the repository or under the gitignored `data/` directory.

### JSON snapshot (raw exploration)

```bash
curl --create-dirs "https://de1.api.radio-browser.info/json/stations?limit=100000&hidebroken=true" -o data/stations-100k.json
```

### CSV snapshot (ready for `prisma/seed.ts`)

`prisma/seed.ts` ingests Radio Browser CSV exports using the columns `name`, `country`, `countrycode`, `language`, `url_resolved`, `homepage`, `favicon`, and `tags` (deduplicating on `stream_url`):

```bash
# 1. Download working stations as CSV
curl --create-dirs "https://de1.api.radio-browser.info/csv/stations?limit=100000&hidebroken=true" -o data/stations-100k.csv

# 2. Preview parsed count without writing to PostgreSQL
SEED_CSV_PATH=data/stations-100k.csv pnpm db:seed --dry-run

# 3. Seed the database
SEED_CSV_PATH=data/stations-100k.csv pnpm db:seed
```

---

## Ideas Worth Exploring

- **Shareable station deep links** — Direct per-station URLs (inspired by Radio Garden's `/visit/...` links) so listeners can bookmark or share a specific station.
- **Richer discovery filters in the UI** — Surface `tag` and `language` filtering in the explorer (both are already indexed in PostgreSQL and supported by `GET /api/radio/stations`).
- **Stream health & refresh workflow** — Periodic Radio Browser CSV sync or lightweight stream-availability checks to prune dead URLs over time.
