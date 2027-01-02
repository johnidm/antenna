import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { InvalidCursorError } from '@/domain/pagination'
import type { Station } from '@/domain/station'
import { closeDb, setDbForTesting } from '@/server/db.server'
import {
  countStations,
  getCountryNameByCode,
  getDailyStationCandidates,
  getRandomStation,
  getRandomStations,
  getRelatedStations,
  getStationById,
  getStationBySlug,
  getStationSlugsPage,
  getStationsPaginated,
  listCountries,
} from '@/server/repositories/stations.server'

type SeedStation = Station & { deletedAt?: string | null }

const STATION_SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS radio_station (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  country TEXT,
  country_code TEXT,
  language TEXT,
  stream_url TEXT UNIQUE,
  homepage_url TEXT,
  logo_url TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  deleted_at DATETIME
);

CREATE INDEX IF NOT EXISTS idx_radio_station_name_id
  ON radio_station (name, id);

CREATE INDEX IF NOT EXISTS idx_radio_station_country_id
  ON radio_station (country, id);

CREATE INDEX IF NOT EXISTS idx_radio_station_language
  ON radio_station (language);

CREATE INDEX IF NOT EXISTS idx_radio_station_deleted_at
  ON radio_station (deleted_at);

CREATE UNIQUE INDEX IF NOT EXISTS idx_radio_station_slug
  ON radio_station (slug);
`

function makeStation(id: string, name: string, overrides: Partial<SeedStation> = {}): SeedStation {
  return {
    id,
    name,
    slug: id,
    country: 'Brazil',
    countryCode: 'BR',
    language: 'portuguese',
    streamUrl: `https://stream.example.com/${id}`,
    homepageUrl: `https://example.com/${id}`,
    logoUrl: null,
    tags: ['rock'],
    ...overrides,
  }
}

function seedInMemoryDb(stations: readonly SeedStation[]): DatabaseSync {
  const db = new DatabaseSync(':memory:')
  db.exec(STATION_SCHEMA_DDL)

  const insertStation = db.prepare(`
    INSERT OR IGNORE INTO radio_station (
      id, name, slug, country, country_code, language, stream_url, homepage_url, logo_url, tags, deleted_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  db.exec('BEGIN')
  try {
    for (const station of stations) {
      const normalizedTags = [...new Set(station.tags.map((t) => t.trim()).filter(Boolean))]
      insertStation.run(
        station.id,
        station.name,
        station.slug,
        station.country,
        station.countryCode,
        station.language,
        station.streamUrl,
        station.homepageUrl,
        station.logoUrl,
        JSON.stringify(normalizedTags),
        station.deletedAt ?? null,
      )
    }
    db.exec('COMMIT')
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }

  setDbForTesting(db)
  return db
}

describe('stations repository (SQLite)', () => {
  beforeEach(() => {
    closeDb()
  })

  afterEach(() => {
    closeDb()
  })

  describe('getDailyStationCandidates', () => {
    const complete = (id: string, overrides: Partial<SeedStation> = {}) =>
      makeStation(id, id, { logoUrl: `https://example.com/${id}.png`, ...overrides })
    const firstId = async (day: number) => (await getDailyStationCandidates(day, 1))[0]?.id

    it('is stable within a day and changes the next day', async () => {
      const stations = [complete('st-1'), complete('st-2'), complete('st-3')]
      seedInMemoryDb(stations)
      const first = await getDailyStationCandidates(20_000, 1)
      expect(await getDailyStationCandidates(20_000, 1)).toEqual(first)
      expect(await firstId(20_001)).not.toBe(first[0]?.id)

      closeDb()
      seedInMemoryDb(stations)
      expect(await getDailyStationCandidates(20_000, 1)).toEqual(first)
    })

    it('returns the day pick first, then following ids, wrapping without duplicates', async () => {
      const stations = ['st-1', 'st-2', 'st-3', 'st-4', 'st-5'].map((id) => complete(id))
      seedInMemoryDb(stations)
      for (let day = 20_000; day < 20_005; day++) {
        const ids = (await getDailyStationCandidates(day, 3)).map((s) => s.id)
        const start = stations.findIndex((s) => s.id === ids[0])
        expect(ids).toEqual([0, 1, 2].map((k) => stations[(start + k) % stations.length].id))
      }

      const all = await getDailyStationCandidates(20_000, 10)
      expect(new Set(all.map((s) => s.id)).size).toBe(stations.length)
      expect(await getDailyStationCandidates(20_000, 0)).toEqual([])
    })

    it('only picks complete stations when any exist', async () => {
      seedInMemoryDb([
        complete('st-deleted', { deletedAt: '2026-01-01' }),
        complete('st-http', { streamUrl: 'http://stream.example.com/x' }),
        complete('st-no-stream', { streamUrl: null }),
        complete('st-no-logo', { logoUrl: null }),
        complete('st-no-country', { country: null }),
        complete('st-no-tags', { tags: [] }),
        complete('st-no-genre', { tags: ['orf'] }),
        complete('st-ok'),
      ])
      for (let day = 20_000; day < 20_008; day++) {
        expect((await getDailyStationCandidates(day, 6)).map((s) => s.id)).toEqual(['st-ok'])
      }
    })

    it('falls back to any playable station, then to none', async () => {
      seedInMemoryDb([makeStation('st-1', 'Alpha'), makeStation('st-2', 'B', { streamUrl: null })])
      expect(await firstId(20_000)).toBe('st-1')

      closeDb()
      seedInMemoryDb([])
      expect(await getDailyStationCandidates(20_000, 6)).toEqual([])
    })
  })

  describe('countStations & listCountries', () => {
    it('returns total station count and countries ordered by station count then alphabetically', async () => {
      seedInMemoryDb([
        makeStation('st-1', 'Alpha', { country: 'Germany', countryCode: 'de' }),
        makeStation('st-2', 'Beta', { country: 'Argentina', countryCode: 'AR' }),
        makeStation('st-3', 'Gamma', { country: 'Germany', countryCode: 'DE' }),
        makeStation('st-4', 'Delta', { country: null, countryCode: null }),
        makeStation('st-5', 'Epsilon', { country: 'Brazil', countryCode: null }),
      ])

      await expect(countStations()).resolves.toBe(5)
      await expect(listCountries()).resolves.toEqual([
        { name: 'Germany', code: 'DE', stationCount: 2 },
        { name: 'Argentina', code: 'AR', stationCount: 1 },
        { name: 'Brazil', code: null, stationCount: 1 },
      ])
    })

    it('invalidates the per-db cache when the database handle is replaced', async () => {
      seedInMemoryDb([makeStation('st-1', 'Alpha', { country: 'Germany', countryCode: 'DE' })])
      await expect(listCountries()).resolves.toEqual([
        { name: 'Germany', code: 'DE', stationCount: 1 },
      ])

      seedInMemoryDb([makeStation('st-2', 'Beta', { country: 'Japan', countryCode: 'JP' })])
      await expect(listCountries()).resolves.toEqual([
        { name: 'Japan', code: 'JP', stationCount: 1 },
      ])
    })
  })

  describe('getCountryNameByCode', () => {
    it('resolves the matching country name for a known country code', async () => {
      seedInMemoryDb([
        makeStation('st-1', 'Alpha', { country: 'Germany', countryCode: 'DE' }),
        makeStation('st-2', 'Beta', { country: 'Argentina', countryCode: 'AR' }),
      ])

      await expect(getCountryNameByCode('DE')).resolves.toBe('Germany')
    })

    it('returns null for an unknown country code', async () => {
      seedInMemoryDb([makeStation('st-1', 'Alpha', { country: 'Germany', countryCode: 'DE' })])

      await expect(getCountryNameByCode('ZZ')).resolves.toBeNull()
    })

    it('ignores soft-deleted stations', async () => {
      seedInMemoryDb([
        makeStation('st-1', 'Alpha', {
          country: 'Germany',
          countryCode: 'DE',
          deletedAt: '2024-01-01T00:00:00.000Z',
        }),
      ])

      await expect(getCountryNameByCode('DE')).resolves.toBeNull()
    })
  })

  describe('getStationById & getRelatedStations', () => {
    it('looks up a station by id as a plain object and returns null when missing', async () => {
      const station = makeStation('st-1', 'Alpha FM', { tags: ['jazz', 'mpb'] })
      seedInMemoryDb([station])

      const found = await getStationById('st-1')
      expect(found).toEqual(station)
      expect(Object.getPrototypeOf(found)).toBe(Object.prototype)
      await expect(getStationById('missing')).resolves.toBeNull()
    })

    it('ranks related playable stations by overlapping tags and country while excluding unplayable and source', async () => {
      const source = makeStation('st-src', 'Source', { tags: ['jazz', 'mpb'] })
      const countryOnly = makeStation('st-1', 'Country Only', { tags: ['news'] })
      const tagAndCountry = makeStation('st-2', 'Best Match', { tags: ['jazz', 'mpb'] })
      const oneTag = makeStation('st-3', 'One Tag', {
        country: 'France',
        countryCode: 'FR',
        language: 'french',
        tags: ['jazz'],
      })
      const unplayable = makeStation('st-4', 'Unplayable Best', {
        streamUrl: null,
        tags: ['jazz', 'mpb'],
      })

      seedInMemoryDb([source, countryOnly, tagAndCountry, oneTag, unplayable])

      const related = await getRelatedStations(source, 2)
      expect(related.map((s) => s.id)).toEqual(['st-2', 'st-3'])
    })

    it('keeps strong tag matches even when many alphabetical country-only stations exist', async () => {
      const source = makeStation('st-src', 'Source', { tags: ['jazz'] })
      const countryOnlyBatch = Array.from({ length: 10 }, (_, idx) =>
        makeStation(`st-a-${idx}`, `Alpha News ${idx}`, { tags: ['news'] }),
      )
      const lateTagMatch = makeStation('st-z', 'ZZ Jazz Club', {
        country: 'France',
        countryCode: 'FR',
        language: 'french',
        tags: ['jazz'],
      })

      seedInMemoryDb([source, ...countryOnlyBatch, lateTagMatch])

      const related = await getRelatedStations(source, 1)
      expect(related.map((s) => s.id)).toEqual(['st-z'])
    })

    it('falls back to language affinity when source has no tags or country, and short-circuits when empty', async () => {
      const langOnly = makeStation('st-lang', 'Lang Source', {
        country: null,
        countryCode: null,
        language: 'spanish',
        tags: [],
      })
      const langMatch = makeStation('st-match', 'Spanish Hit', {
        country: 'Spain',
        countryCode: 'ES',
        language: 'spanish',
        tags: ['pop'],
      })
      const isolated = makeStation('st-iso', 'Isolated', {
        country: null,
        countryCode: null,
        language: null,
        tags: [],
      })

      seedInMemoryDb([langOnly, langMatch, isolated])

      const relatedByLang = await getRelatedStations(langOnly, 4)
      expect(relatedByLang.map((s) => s.id)).toEqual(['st-match'])

      await expect(getRelatedStations(isolated, 4)).resolves.toEqual([])
      await expect(getRelatedStations(langOnly, 0)).resolves.toEqual([])
    })
  })

  describe('getRandomStations', () => {
    it('returns empty array when table is empty or take is non-positive', async () => {
      seedInMemoryDb([])

      await expect(getRandomStations(10)).resolves.toEqual([])
      await expect(getRandomStations(0)).resolves.toEqual([])
      await expect(getRandomStations(-5)).resolves.toEqual([])
    })

    it('returns only playable stations without duplicates when catalog is smaller than take', async () => {
      seedInMemoryDb([
        makeStation('st-1', 'Alpha'),
        makeStation('st-2', 'Beta'),
        makeStation('st-3', 'Unplayable', { streamUrl: null }),
      ])

      const result = await getRandomStations(32)
      expect(result).toHaveLength(2)
      expect(result.map((s) => s.id).sort()).toEqual(['st-1', 'st-2'])
      expect(result.every((s) => s.streamUrl !== null)).toBe(true)
    })

    it('samples distinct playable stations via rowid fast path on large catalogs', async () => {
      const stations = Array.from({ length: 2100 }, (_, i) =>
        makeStation(`st-${String(i).padStart(4, '0')}`, `Station ${i}`, {
          streamUrl: i % 10 === 0 ? null : `https://stream.example.com/${i}`,
        }),
      )
      seedInMemoryDb(stations)

      const result = await getRandomStations(20)
      expect(result).toHaveLength(20)
      expect(new Set(result.map((s) => s.id)).size).toBe(20)
      expect(result.every((s) => s.streamUrl !== null)).toBe(true)
    })
  })

  describe('getStationsPaginated', () => {
    it('paginates forward and backward symmetrically by name asc and desc', async () => {
      seedInMemoryDb([
        makeStation('id-a', 'Alpha'),
        makeStation('id-b', 'Beta'),
        makeStation('id-c', 'Charlie'),
        makeStation('id-d', 'Delta'),
        makeStation('id-e', 'Echo'),
      ])

      const p1 = await getStationsPaginated({ pageSize: 2, sortBy: 'name', order: 'asc' })
      expect(p1.items.map((s) => s.id)).toEqual(['id-a', 'id-b'])
      expect(p1.hasMore).toBe(true)
      expect(p1.hasPrev).toBe(false)

      const p2 = await getStationsPaginated({
        pageSize: 2,
        cursorId: 'id-b',
        sortBy: 'name',
        order: 'asc',
      })
      expect(p2.items.map((s) => s.id)).toEqual(['id-c', 'id-d'])
      expect(p2.hasMore).toBe(true)
      expect(p2.hasPrev).toBe(true)

      const p3 = await getStationsPaginated({
        pageSize: 2,
        cursorId: 'id-d',
        sortBy: 'name',
        order: 'asc',
      })
      expect(p3.items.map((s) => s.id)).toEqual(['id-e'])
      expect(p3.hasMore).toBe(false)
      expect(p3.hasPrev).toBe(true)

      // Backward from id-e => [id-c, id-d] with hasPrev=true and hasMore=true
      const backToP2 = await getStationsPaginated({
        pageSize: 2,
        beforeId: 'id-e',
        sortBy: 'name',
        order: 'asc',
      })
      expect(backToP2.items.map((s) => s.id)).toEqual(['id-c', 'id-d'])
      expect(backToP2.hasMore).toBe(true)
      expect(backToP2.hasPrev).toBe(true)

      // Backward from id-c => [id-a, id-b] reaching very first page (hasPrev=false)
      const backToP1 = await getStationsPaginated({
        pageSize: 2,
        beforeId: 'id-c',
        sortBy: 'name',
        order: 'asc',
      })
      expect(backToP1.items.map((s) => s.id)).toEqual(['id-a', 'id-b'])
      expect(backToP1.hasMore).toBe(true)
      expect(backToP1.hasPrev).toBe(false)

      // Backward from very first item => empty
      const beforeFirst = await getStationsPaginated({
        pageSize: 2,
        beforeId: 'id-a',
        sortBy: 'name',
        order: 'asc',
      })
      expect(beforeFirst).toEqual({ items: [], hasMore: false, hasPrev: false })

      // Descending order forward & backward
      const desc1 = await getStationsPaginated({ pageSize: 2, sortBy: 'name', order: 'desc' })
      expect(desc1.items.map((s) => s.id)).toEqual(['id-e', 'id-d'])
      const desc2 = await getStationsPaginated({
        pageSize: 2,
        cursorId: 'id-d',
        sortBy: 'name',
        order: 'desc',
      })
      expect(desc2.items.map((s) => s.id)).toEqual(['id-c', 'id-b'])
      const descBack = await getStationsPaginated({
        pageSize: 2,
        beforeId: 'id-c',
        sortBy: 'name',
        order: 'desc',
      })
      expect(descBack.items.map((s) => s.id)).toEqual(['id-e', 'id-d'])
      expect(descBack.hasPrev).toBe(false)
    })

    it('matches PostgreSQL NULL ordering when sorting and paginating by country', async () => {
      seedInMemoryDb([
        makeStation('id-1', 'S1', { country: 'Argentina' }),
        makeStation('id-2', 'S2', { country: 'Brazil' }),
        makeStation('id-3', 'S3', { country: null }),
        makeStation('id-4', 'S4', { country: null }),
      ])

      // ASC => NULLS LAST: Argentina, Brazil, null(id-3), null(id-4)
      const asc1 = await getStationsPaginated({ pageSize: 2, sortBy: 'country', order: 'asc' })
      expect(asc1.items.map((s) => s.id)).toEqual(['id-1', 'id-2'])

      const asc2 = await getStationsPaginated({
        pageSize: 2,
        cursorId: 'id-2',
        sortBy: 'country',
        order: 'asc',
      })
      expect(asc2.items.map((s) => s.id)).toEqual(['id-3', 'id-4'])
      expect(asc2.hasMore).toBe(false)

      const ascBack = await getStationsPaginated({
        pageSize: 2,
        beforeId: 'id-4',
        sortBy: 'country',
        order: 'asc',
      })
      expect(ascBack.items.map((s) => s.id)).toEqual(['id-2', 'id-3'])
      expect(ascBack.hasPrev).toBe(true)

      // DESC => NULLS FIRST: null(id-3), null(id-4), Brazil, Argentina
      const desc1 = await getStationsPaginated({ pageSize: 2, sortBy: 'country', order: 'desc' })
      expect(desc1.items.map((s) => s.id)).toEqual(['id-3', 'id-4'])

      const desc2 = await getStationsPaginated({
        pageSize: 2,
        cursorId: 'id-4',
        sortBy: 'country',
        order: 'desc',
      })
      expect(desc2.items.map((s) => s.id)).toEqual(['id-2', 'id-1'])
      expect(desc2.hasMore).toBe(false)

      const descBack = await getStationsPaginated({
        pageSize: 2,
        beforeId: 'id-2',
        sortBy: 'country',
        order: 'desc',
      })
      expect(descBack.items.map((s) => s.id)).toEqual(['id-3', 'id-4'])
      expect(descBack.hasPrev).toBe(false)
    })

    it('filters by Unicode case-insensitive substring search, short queries, special chars, country, language, and tag', async () => {
      seedInMemoryDb([
        makeStation('id-1', 'Rádio Música 100% Rock', {
          country: 'Brazil',
          language: 'portuguese',
          tags: ['rock', 'mpb'],
        }),
        makeStation('id-2', 'Rock-OR-Jazz "Live" FM', {
          country: 'France',
          language: 'french',
          tags: ['jazz', 'rock'],
        }),
        makeStation('id-3', 'Classic_News 88', {
          country: 'Germany',
          language: 'german',
          tags: ['news'],
        }),
      ])

      // 3+ char Unicode case-insensitive search
      const unicodeRes = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: 'MÚSICA',
      })
      expect(unicodeRes.items.map((s) => s.id)).toEqual(['id-1'])

      // 2-char fallback search
      const shortRes = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: 'fm',
      })
      expect(shortRes.items.map((s) => s.id)).toEqual(['id-2'])

      // Literal LIKE wildcards and quote/operator characters
      const pctRes = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: '100%',
      })
      expect(pctRes.items.map((s) => s.id)).toEqual(['id-1'])

      const quoteOpRes = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: 'OR-Jazz "Live"',
      })
      expect(quoteOpRes.items.map((s) => s.id)).toEqual(['id-2'])

      // Combined country + language + tag filter
      const filteredRes = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        country: 'France',
        language: 'french',
        tag: 'jazz',
      })
      expect(filteredRes.items.map((s) => s.id)).toEqual(['id-2'])
    })

    it('matches a query against country, language, and tags, not only the station name', async () => {
      seedInMemoryDb([
        makeStation('kp-1', 'Central Broadcast', {
          country: 'North Korea',
          countryCode: 'KP',
          language: 'korean',
          tags: ['music', 'news'],
        }),
        makeStation('kp-2', 'Pyongyang FM', {
          country: 'North Korea',
          countryCode: 'KP',
          language: 'korean',
          tags: ['music'],
        }),
        makeStation('kp-3', 'Voice of Korea', {
          country: 'North Korea',
          countryCode: 'KP',
          language: 'korean',
          tags: ['news'],
        }),
        makeStation('br-1', 'Radio Nacional', {
          country: 'Brazil',
          countryCode: 'BR',
          language: 'portuguese',
          tags: ['news'],
        }),
        makeStation('fr-1', 'Club Night', {
          country: 'France',
          countryCode: 'FR',
          language: 'french',
          tags: ['smooth jazz'],
        }),
      ])

      const byCountry = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: 'north korea',
      })
      expect(byCountry.items.map((s) => s.id)).toEqual(['kp-1', 'kp-2', 'kp-3'])

      const byCountryUpper = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: 'NORTH KOREA',
      })
      expect(byCountryUpper.items.map((s) => s.id)).toEqual(['kp-1', 'kp-2', 'kp-3'])

      const byLanguage = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: 'PORTUGUESE',
      })
      expect(byLanguage.items.map((s) => s.id)).toEqual(['br-1'])

      const byTag = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: 'smooth',
      })
      expect(byTag.items.map((s) => s.id)).toEqual(['fr-1'])

      const withCountryFilter = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: 'news',
        country: 'Brazil',
      })
      expect(withCountryFilter.items.map((s) => s.id)).toEqual(['br-1'])

      const firstPage = await getStationsPaginated({
        pageSize: 2,
        sortBy: 'name',
        order: 'asc',
        query: 'north korea',
      })
      expect(firstPage.items.map((s) => s.id)).toEqual(['kp-1', 'kp-2'])
      expect(firstPage.hasMore).toBe(true)
      expect(firstPage.hasPrev).toBe(false)

      const secondPage = await getStationsPaginated({
        pageSize: 2,
        cursorId: 'kp-2',
        sortBy: 'name',
        order: 'asc',
        query: 'north korea',
      })
      expect(secondPage.items.map((s) => s.id)).toEqual(['kp-3'])
      expect(secondPage.hasMore).toBe(false)
      expect(secondPage.hasPrev).toBe(true)
    })

    it('filters by ISO countryCode across variant country spellings (e.g. TR)', async () => {
      seedInMemoryDb([
        makeStation('tr-1', 'Istanbul FM', { country: 'Türkiye', countryCode: 'TR' }),
        makeStation('tr-2', 'Ankara Radio', { country: 'TÃ¼rkiye', countryCode: 'TR' }),
        makeStation('br-1', 'Rio FM', { country: 'Brazil', countryCode: 'BR' }),
      ])

      const res = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        countryCode: 'TR',
      })
      expect(res.items.map((s) => s.id)).toEqual(['tr-2', 'tr-1'])

      const randomTr = await getRandomStation({ countryCode: 'TR' })
      expect(randomTr?.countryCode).toBe('TR')
    })

    it('throws InvalidCursorError when cursorId or beforeId does not exist', async () => {
      seedInMemoryDb([makeStation('id-1', 'Alpha')])

      await expect(
        getStationsPaginated({
          pageSize: 20,
          cursorId: 'missing-id',
          sortBy: 'name',
          order: 'asc',
        }),
      ).rejects.toBeInstanceOf(InvalidCursorError)

      await expect(
        getStationsPaginated({
          pageSize: 20,
          beforeId: 'missing-id',
          sortBy: 'name',
          order: 'asc',
        }),
      ).rejects.toBeInstanceOf(InvalidCursorError)
    })
  })

  describe('getStationBySlug & getStationSlugsPage', () => {
    it('looks up live stations by slug and ignores soft-deleted ones', async () => {
      const live = makeStation('st-1', 'Alpha FM', { slug: 'alpha-fm' })
      const gone = makeStation('st-2', 'Alpha FM', {
        slug: 'alpha-fm-2',
        deletedAt: '2026-12-03T00:00:00.000Z',
      })
      seedInMemoryDb([live, gone])

      const { deletedAt: _deletedAt, ...expected } = live
      await expect(getStationBySlug('alpha-fm')).resolves.toEqual(expected)
      await expect(getStationBySlug('alpha-fm-2')).resolves.toBeNull()
      await expect(getStationBySlug('st-2')).resolves.toBeNull()
    })

    it('pages live slugs in id order', async () => {
      seedInMemoryDb([
        makeStation('st-2', 'Beta', { slug: 'beta' }),
        makeStation('st-1', 'Alpha', { slug: 'alpha' }),
        makeStation('st-3', 'Gone', { slug: 'gone', deletedAt: '2026-12-03T00:00:00.000Z' }),
      ])

      await expect(getStationSlugsPage({ limit: 10, offset: 0 })).resolves.toEqual([
        'alpha',
        'beta',
      ])
    })
  })

  describe('soft deletes (deleted_at)', () => {
    it('excludes soft-deleted stations from all queries and rejects deleted cursor IDs', async () => {
      const active = makeStation('st-active', 'Active Rock', {
        country: 'Brazil',
        tags: ['rock'],
      })
      const deleted = makeStation('st-deleted', 'Deleted Rock', {
        country: 'Atlantis',
        tags: ['rock'],
        deletedAt: '2026-12-03T00:00:00.000Z',
      })

      seedInMemoryDb([active, deleted])

      await expect(countStations()).resolves.toBe(1)
      await expect(listCountries()).resolves.toEqual([
        { name: 'Brazil', code: 'BR', stationCount: 1 },
      ])
      await expect(getStationById('st-deleted')).resolves.toBeNull()
      await expect(getStationById('st-active')).resolves.toMatchObject({ id: 'st-active' })
      await expect(getRelatedStations(active, 4)).resolves.toEqual([])

      const random = await getRandomStations(10)
      expect(random.map((s) => s.id)).toEqual(['st-active'])

      await expect(getRandomStation({ tag: 'rock' })).resolves.toMatchObject({ id: 'st-active' })
      await expect(getRandomStation({ country: 'Atlantis' })).resolves.toBeNull()

      const paginated = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: 'rock',
      })
      expect(paginated.items.map((s) => s.id)).toEqual(['st-active'])

      await expect(
        getStationsPaginated({
          pageSize: 10,
          cursorId: 'st-deleted',
          sortBy: 'name',
          order: 'asc',
        }),
      ).rejects.toBeInstanceOf(InvalidCursorError)
    })
  })

  describe('getRandomStation', () => {
    it('returns an active playable station when called with no filters and null on empty/unplayable catalog', async () => {
      seedInMemoryDb([])
      await expect(getRandomStation()).resolves.toBeNull()

      seedInMemoryDb([
        makeStation('st-null', 'No Stream', { streamUrl: null }),
        makeStation('st-del', 'Deleted', { deletedAt: '2026-12-03T00:00:00.000Z' }),
      ])
      await expect(getRandomStation()).resolves.toBeNull()

      seedInMemoryDb([
        makeStation('st-null', 'No Stream', { streamUrl: null }),
        makeStation('st-ok', 'Playable FM'),
      ])
      await expect(getRandomStation()).resolves.toMatchObject({
        id: 'st-ok',
        streamUrl: 'https://stream.example.com/st-ok',
      })
    })

    it('filters by exact country, language, and tag individually and in combination', async () => {
      seedInMemoryDb([
        makeStation('st-br-rock', 'Rock Brasil', {
          country: 'Brazil',
          language: 'portuguese',
          tags: ['rock', 'indie'],
        }),
        makeStation('st-br-jazz', 'Jazz Brasil', {
          country: 'Brazil',
          language: 'portuguese',
          tags: ['jazz'],
        }),
        makeStation('st-jp-jazz', 'Tokyo Jazz', {
          country: 'Japan',
          language: 'japanese',
          tags: ['jazz'],
        }),
        makeStation('st-jp-null', 'Tokyo Silent', {
          country: 'Japan',
          language: 'japanese',
          tags: ['jazz'],
          streamUrl: null,
        }),
        makeStation('st-jp-del', 'Tokyo Deleted', {
          country: 'Japan',
          language: 'japanese',
          tags: ['ambient'],
          deletedAt: '2026-12-03T00:00:00.000Z',
        }),
      ])

      await expect(getRandomStation({ country: 'Japan' })).resolves.toMatchObject({
        id: 'st-jp-jazz',
      })
      await expect(getRandomStation({ language: 'japanese' })).resolves.toMatchObject({
        id: 'st-jp-jazz',
      })
      await expect(getRandomStation({ tag: 'indie' })).resolves.toMatchObject({
        id: 'st-br-rock',
      })
      await expect(
        getRandomStation({ country: 'Brazil', language: 'portuguese', tag: 'jazz' }),
      ).resolves.toMatchObject({
        id: 'st-br-jazz',
      })
      await expect(getRandomStation({ country: 'Japan', tag: 'rock' })).resolves.toBeNull()
      await expect(getRandomStation({ tag: 'ambient' })).resolves.toBeNull()
    })

    it('avoids excludeId when another matching station exists and returns null when only excludeId matches', async () => {
      seedInMemoryDb([
        makeStation('st-1', 'Alpha BR', { country: 'Brazil', tags: ['rock'] }),
        makeStation('st-2', 'Beta BR', { country: 'Brazil', tags: ['rock'] }),
        makeStation('st-3', 'Only JP', { country: 'Japan', tags: ['jazz'] }),
      ])

      // Filtered: 2 Brazil stations -> excluding st-1 always returns st-2
      for (let i = 0; i < 6; i++) {
        await expect(
          getRandomStation({ country: 'Brazil', excludeId: 'st-1' }),
        ).resolves.toMatchObject({ id: 'st-2' })
      }

      // Filtered: 1 Japan station -> excluding st-3 returns null (no other match in scope)
      await expect(getRandomStation({ country: 'Japan', excludeId: 'st-3' })).resolves.toBeNull()

      // Unfiltered: 3 stations -> excluding st-1 never returns st-1
      for (let i = 0; i < 6; i++) {
        const picked = await getRandomStation({ excludeId: 'st-1' })
        expect(picked).not.toBeNull()
        expect(picked?.id).not.toBe('st-1')
      }
    })
  })
})
