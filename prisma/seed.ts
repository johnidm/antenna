import 'dotenv/config'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const DEFAULT_FIXTURE_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures/sample-stations.csv',
)
const BATCH_SIZE = 500

type StationSeedRow = {
  id: string
  name: string
  country: string | null
  countryCode: string | null
  language: string | null
  streamUrl: string | null
  homepageUrl: string | null
  logoUrl: string | null
  tags: string[]
}

function generateUuidV7(): string {
  const bytes = randomBytes(16)
  const timestamp = BigInt(Date.now())

  bytes[0] = Number((timestamp >> 40n) & 0xffn)
  bytes[1] = Number((timestamp >> 32n) & 0xffn)
  bytes[2] = Number((timestamp >> 24n) & 0xffn)
  bytes[3] = Number((timestamp >> 16n) & 0xffn)
  bytes[4] = Number((timestamp >> 8n) & 0xffn)
  bytes[5] = Number(timestamp & 0xffn)

  bytes[6] = (bytes[6] & 0x0f) | 0x70
  bytes[8] = (bytes[8] & 0x3f) | 0x80

  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function parseCsvRecords(content: string): string[][] {
  const records: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  for (let i = 0; i < content.length; i++) {
    const ch = content[i]

    if (inQuotes) {
      if (ch === '"') {
        if (content[i + 1] === '"') {
          field += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\r') {
      if (content[i + 1] === '\n') i += 1
      row.push(field)
      records.push(row)
      row = []
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      records.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    records.push(row)
  }

  return records
}

function cleanOptional(value: string | undefined): string | null {
  if (!value) return null
  const trimmed = value.trim()
  if (trimmed === '' || trimmed.toLowerCase() === 'null') return null
  return trimmed
}

function parseTags(raw: string | undefined): string[] {
  const cleaned = cleanOptional(raw)
  if (!cleaned) return []
  return cleaned
    .split(',')
    .map((tag) => tag.trim())
    .filter((tag) => tag.length > 0)
}

function parseStationsCsv(content: string): StationSeedRow[] {
  const records = parseCsvRecords(content)
  if (records.length <= 1) return []

  const header = records[0].map((col) => col.trim().toLowerCase())
  const idx = {
    name: header.indexOf('name'),
    country: header.indexOf('country'),
    countryCode: header.indexOf('countrycode'),
    language: header.indexOf('language'),
    streamUrl: header.indexOf('url_resolved'),
    homepageUrl: header.indexOf('homepage'),
    logoUrl: header.indexOf('favicon'),
    tags: header.indexOf('tags'),
  }

  if (idx.name === -1) {
    throw new Error('CSV header is missing required "name" column')
  }

  const rows: StationSeedRow[] = []
  const seenStreams = new Set<string>()

  for (let i = 1; i < records.length; i++) {
    const cols = records[i]
    const name = cleanOptional(cols[idx.name])
    if (!name) continue

    const streamUrl = idx.streamUrl >= 0 ? cleanOptional(cols[idx.streamUrl]) : null
    if (streamUrl) {
      if (seenStreams.has(streamUrl)) continue
      seenStreams.add(streamUrl)
    }

    rows.push({
      id: generateUuidV7(),
      name,
      country: idx.country >= 0 ? cleanOptional(cols[idx.country]) : null,
      countryCode: idx.countryCode >= 0 ? cleanOptional(cols[idx.countryCode]) : null,
      language: idx.language >= 0 ? cleanOptional(cols[idx.language]) : null,
      streamUrl,
      homepageUrl: idx.homepageUrl >= 0 ? cleanOptional(cols[idx.homepageUrl]) : null,
      logoUrl: idx.logoUrl >= 0 ? cleanOptional(cols[idx.logoUrl]) : null,
      tags: idx.tags >= 0 ? parseTags(cols[idx.tags]) : [],
    })
  }

  return rows
}

async function seed() {
  const args = process.argv.slice(2)
  const dryRun = args.includes('--dry-run')
  const explicitPath = args.find((arg) => !arg.startsWith('--')) ?? process.env.SEED_CSV_PATH
  const csvPath = explicitPath ? path.resolve(explicitPath) : DEFAULT_FIXTURE_PATH

  const content = await readFile(csvPath, 'utf8')
  const stations = parseStationsCsv(content)

  console.log(`Parsed ${stations.length} stations from ${csvPath}`)

  if (dryRun) {
    console.log('Dry run enabled — skipping database writes.')
    return
  }

  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is required to seed the database')
  }

  const client = new pg.Client({ connectionString })
  await client.connect()

  let inserted = 0
  try {
    for (let offset = 0; offset < stations.length; offset += BATCH_SIZE) {
      const batch = stations.slice(offset, offset + BATCH_SIZE)
      const values: unknown[] = []
      const placeholders: string[] = []

      batch.forEach((station, idx) => {
        const base = idx * 9
        placeholders.push(
          `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9})`,
        )
        values.push(
          station.id,
          station.name,
          station.country,
          station.countryCode,
          station.language,
          station.streamUrl,
          station.homepageUrl,
          station.logoUrl,
          station.tags,
        )
      })

      const result = await client.query(
        `INSERT INTO "radio_station" ("id", "name", "country", "country_code", "language", "stream_url", "homepage_url", "logo_url", "tags")
         VALUES ${placeholders.join(', ')}
         ON CONFLICT ("stream_url") DO NOTHING`,
        values,
      )
      inserted += result.rowCount ?? 0
    }
  } finally {
    await client.end()
  }

  console.log(
    `Seed complete: ${inserted} stations inserted (${stations.length - inserted} skipped as duplicates).`,
  )
}

seed().catch((error) => {
  console.error('Seed failed:', error)
  process.exit(1)
})
