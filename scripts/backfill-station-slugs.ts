/**
 * Fills `radio_station.slug` for every row (soft-deleted ones included, so a
 * restored station keeps its URL) and creates the unique slug index.
 *
 * Run against a catalog copy, after `pnpm db:migrate`:
 *   STATIONS_DB_PATH=/path/to/copy.sqlite pnpm db:backfill-slugs
 *
 * Live stations are slugged before soft-deleted ones so they get the unsuffixed
 * slug. Existing non-empty slugs are kept so published URLs never change; only rows
 * with an empty slug get one, suffixed `-2`, `-3`, … when taken.
 */
import { DatabaseSync } from 'node:sqlite'
import { claimUniqueSlug, isValidStationSlug } from '../src/domain/slug.ts'

const dbPath = process.env.STATIONS_DB_PATH?.trim() || 'src/server/data/stations.sqlite'
const db = new DatabaseSync(dbPath)

type Row = { id: string; name: string; slug: string }

const rows = db.prepare('SELECT id, name, slug FROM radio_station ORDER BY deleted_at IS NOT NULL, id').all() as Row[]
const used = new Set(rows.filter((row) => row.slug).map((row) => row.slug))
const update = db.prepare('UPDATE radio_station SET slug = ? WHERE id = ?')

let filled = 0
db.exec('BEGIN')
try {
  for (const row of rows) {
    if (row.slug) continue
    const slug = claimUniqueSlug(row.name, used)
    if (!isValidStationSlug(slug)) {
      throw new Error(`Invalid slug ${JSON.stringify(slug)} for station ${row.id}`)
    }
    update.run(slug, row.id)
    filled += 1
  }
  db.exec(
    'CREATE UNIQUE INDEX IF NOT EXISTS `idx_radio_station_slug` ON `radio_station` (`slug`)',
  )
  db.exec('COMMIT')
} catch (error) {
  db.exec('ROLLBACK')
  throw error
}

db.exec('VACUUM')
db.close()
console.log(`Backfilled ${filled} of ${rows.length} station slugs in ${dbPath}`)
