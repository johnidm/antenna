import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { POPULAR_GENRES } from '@/domain/genres'

describe('domain/genres', () => {
  it('defines unique, non-empty labels and tags', () => {
    expect(POPULAR_GENRES.length).toBeGreaterThanOrEqual(40)

    const labels = new Set<string>()
    const tags = new Set<string>()

    for (const genre of POPULAR_GENRES) {
      expect(genre.label.trim()).toBe(genre.label)
      expect(genre.label.length).toBeGreaterThan(0)
      expect(genre.tag.trim()).toBe(genre.tag)
      expect(genre.tag.length).toBeGreaterThan(0)
      expect(labels.has(genre.label)).toBe(false)
      expect(tags.has(genre.tag)).toBe(false)
      labels.add(genre.label)
      tags.add(genre.tag)
    }
  })

  it('backs every curated genre tag with active playable stations in stations.sqlite', () => {
    const dbPath = path.resolve(process.cwd(), 'src/server/data/stations.sqlite')
    const db = new DatabaseSync(dbPath, { readOnly: true })
    try {
      const placeholders = POPULAR_GENRES.map(() => '?').join(', ')
      const rows = db
        .prepare(`
          SELECT je.value AS tag, COUNT(DISTINCT rs.id) AS count
          FROM radio_station rs, json_each(rs.tags) je
          WHERE rs.deleted_at IS NULL
            AND rs.stream_url IS NOT NULL
            AND je.value IN (${placeholders})
          GROUP BY je.value
        `)
        .all(...POPULAR_GENRES.map((genre) => genre.tag)) as Array<{ tag: string; count: number }>

      const countsByTag = new Map(rows.map((row) => [row.tag, Number(row.count)]))
      const underpopulated: Array<{ tag: string; count: number }> = []
      for (const genre of POPULAR_GENRES) {
        const stationCount = countsByTag.get(genre.tag) ?? 0
        if (stationCount < 50) {
          underpopulated.push({ tag: genre.tag, count: stationCount })
        }
      }

      expect(underpopulated).toEqual([])
    } finally {
      db.close()
    }
  })
})
