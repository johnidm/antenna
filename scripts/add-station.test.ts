import { DatabaseSync } from 'node:sqlite'
import { afterEach, describe, expect, it } from 'vitest'
import { closeDb, setDbForTesting } from '@/server/db.server'
import { getStationById, getStationsPaginated } from '@/server/repositories/stations.server'
import {
  formatStationPreview,
  generateUuidV7,
  insertNewStation,
  isConfirmedAnswer,
  type NewStationDraft,
  normalizeCountryCode,
  normalizeLanguage,
  normalizeOptionalText,
  parseAddStationArgs,
  parseTagsInput,
  validateHttpUrl,
  validateStationName,
} from './add-station-lib.ts'
import { DEFAULT_DB_PATH } from './check-streams-lib.ts'

const FULL_SCHEMA_DDL = `
CREATE TABLE radio_station (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_lower TEXT NOT NULL,
  country TEXT,
  country_code TEXT,
  language TEXT,
  stream_url TEXT UNIQUE,
  homepage_url TEXT,
  logo_url TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  deleted_at DATETIME
);
`

function createFullInMemoryDb(): DatabaseSync {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(FULL_SCHEMA_DDL)
  setDbForTesting(sqlite)
  return sqlite
}

afterEach(() => {
  closeDb()
})

describe('add-station CLI library', () => {
  describe('generateUuidV7', () => {
    it('generates unique RFC 9562 UUIDv7 strings', () => {
      const id1 = generateUuidV7(1_733_000_000_000)
      const id2 = generateUuidV7(1_733_000_000_000)
      const uuidv7Pattern = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

      expect(id1).toMatch(uuidv7Pattern)
      expect(id2).toMatch(uuidv7Pattern)
      expect(id1).not.toBe(id2)
    })
  })

  describe('parseAddStationArgs', () => {
    it('handles defaults, STATIONS_DB_PATH, leading --, and explicit flags', () => {
      expect(parseAddStationArgs([], {})).toEqual({
        dbPath: DEFAULT_DB_PATH,
        name: undefined,
        streamUrl: undefined,
        country: undefined,
        countryCode: undefined,
        language: undefined,
        homepageUrl: undefined,
        logoUrl: undefined,
        tags: undefined,
        noColor: false,
        help: false,
      })

      expect(parseAddStationArgs([], { STATIONS_DB_PATH: '/tmp/custom.sqlite' }).dbPath).toBe(
        '/tmp/custom.sqlite',
      )

      const parsed = parseAddStationArgs([
        '--',
        '--db',
        '/tmp/copy.sqlite',
        '--name',
        'Rádio Aurora',
        '--stream-url',
        'https://stream.example.com/aurora',
        '--country',
        'Brazil',
        '--country-code',
        'br',
        '--language',
        'Portuguese',
        '--homepage-url',
        'https://aurora.example.com',
        '--logo-url',
        'https://aurora.example.com/logo.png',
        '--tags',
        'jazz, mpb',
        '--no-color',
      ])

      expect(parsed).toMatchObject({
        dbPath: '/tmp/copy.sqlite',
        name: 'Rádio Aurora',
        streamUrl: 'https://stream.example.com/aurora',
        country: 'Brazil',
        countryCode: 'br',
        language: 'Portuguese',
        homepageUrl: 'https://aurora.example.com',
        logoUrl: 'https://aurora.example.com/logo.png',
        tags: 'jazz, mpb',
        noColor: true,
        help: false,
      })
    })
  })

  describe('validators & normalizers', () => {
    it('validates station name, URLs, country code, language, and tags', () => {
      expect(validateStationName('  Aurora FM  ')).toBe('Aurora FM')
      expect(() => validateStationName('   ')).toThrow(/required/i)

      expect(validateHttpUrl('https://stream.example.com/live', { required: true })).toBe(
        'https://stream.example.com/live',
      )
      expect(validateHttpUrl('', { required: false })).toBeNull()
      expect(() => validateHttpUrl('', { required: true })).toThrow(/required/i)
      expect(() => validateHttpUrl('ftp://example.com/live', { required: true })).toThrow(
        /protocol/i,
      )
      expect(() => validateHttpUrl('not-a-url', { required: false })).toThrow(/Invalid URL/i)

      expect(normalizeOptionalText('  Brazil  ')).toBe('Brazil')
      expect(normalizeOptionalText('   ')).toBeNull()

      expect(normalizeCountryCode(' br ')).toBe('BR')
      expect(normalizeCountryCode('')).toBeNull()
      expect(() => normalizeCountryCode('BRA')).toThrow(/2 letters/i)

      expect(normalizeLanguage('  Portuguese ')).toBe('portuguese')
      expect(normalizeLanguage('')).toBeNull()

      expect(parseTagsInput(' jazz, rock , jazz , , mpb ')).toEqual(['jazz', 'rock', 'mpb'])
      expect(parseTagsInput('  ')).toEqual([])
    })

    it('accepts only y/yes for confirmation', () => {
      expect(isConfirmedAnswer('y')).toBe(true)
      expect(isConfirmedAnswer('Y')).toBe(true)
      expect(isConfirmedAnswer(' yes ')).toBe(true)
      expect(isConfirmedAnswer('YES')).toBe(true)
      expect(isConfirmedAnswer('')).toBe(false)
      expect(isConfirmedAnswer('n')).toBe(false)
      expect(isConfirmedAnswer('no')).toBe(false)
      expect(isConfirmedAnswer('yep')).toBe(false)
    })
  })

  describe('formatStationPreview', () => {
    it('renders plain and ANSI-colored preview blocks', () => {
      const draft: NewStationDraft = {
        id: '0193a000-0000-7000-8000-000000000001',
        name: 'Aurora FM',
        country: 'Brazil',
        countryCode: 'BR',
        language: 'portuguese',
        streamUrl: 'https://stream.example.com/aurora',
        homepageUrl: null,
        logoUrl: null,
        tags: ['jazz', 'mpb'],
      }

      const plain = formatStationPreview(draft, '/tmp/stations.sqlite', { color: false })
      expect(plain).not.toContain('\x1b[')
      expect(plain).toContain('Aurora FM')
      expect(plain).toContain('jazz, mpb')
      expect(plain).toContain('(none)')

      const colored = formatStationPreview(draft, '/tmp/stations.sqlite', { color: true })
      expect(colored).toContain('\x1b[')
      expect(colored).toContain('Aurora FM')
    })
  })

  describe('insertNewStation', () => {
    it('atomically inserts into radio_station and is findable by search', async () => {
      const sqlite = createFullInMemoryDb()

      const draft: NewStationDraft = {
        id: generateUuidV7(),
        name: 'Rádio Aurora Jazz',
        country: 'Brazil',
        countryCode: 'BR',
        language: 'portuguese',
        streamUrl: 'https://stream.example.com/aurora-jazz',
        homepageUrl: 'https://aurora.example.com',
        logoUrl: null,
        tags: ['jazz', 'mpb'],
      }

      const inserted = await insertNewStation(sqlite, draft)
      expect(inserted).toEqual({ id: draft.id })

      // 1. Direct lookup by ID
      const fetched = await getStationById(draft.id)
      expect(fetched).toEqual(draft)

      // 2. Substring search
      const bySearch = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        query: 'aurora',
      })
      expect(bySearch.items.map((s) => s.id)).toEqual([draft.id])

      // 3. Tag filter via radio_station.tags (json_each)
      const byTag = await getStationsPaginated({
        pageSize: 10,
        sortBy: 'name',
        order: 'asc',
        tag: 'mpb',
      })
      expect(byTag.items.map((s) => s.id)).toEqual([draft.id])
    })

    it('rejects duplicate streamUrl without inserting a second row', async () => {
      const sqlite = createFullInMemoryDb()

      const first: NewStationDraft = {
        id: generateUuidV7(),
        name: 'First Station',
        country: 'Brazil',
        countryCode: 'BR',
        language: 'portuguese',
        streamUrl: 'https://stream.example.com/shared',
        homepageUrl: null,
        logoUrl: null,
        tags: ['rock'],
      }

      const duplicate: NewStationDraft = {
        ...first,
        id: generateUuidV7(),
        name: 'Duplicate Station',
      }

      await insertNewStation(sqlite, first)
      await expect(insertNewStation(sqlite, duplicate)).rejects.toThrow(/already exists/i)
      await expect(getStationById(duplicate.id)).resolves.toBeNull()
    })
  })
})
