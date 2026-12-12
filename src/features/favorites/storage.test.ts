import { describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'
import {
  FAVORITES_STORAGE_KEY,
  filterFavoriteStations,
  parseStoredFavorites,
  readFavoritesFromStorage,
  writeFavoritesToStorage,
} from '@/features/favorites/storage'

const stationA: Station = {
  id: 'st-1',
  name: 'Nova FM',
  slug: 'nova-fm',
  country: 'Brazil',
  countryCode: 'BR',
  language: 'portuguese',
  streamUrl: 'https://stream.example.com/nova',
  homepageUrl: 'https://nova.example.com',
  logoUrl: 'https://nova.example.com/logo.png',
  tags: ['jazz', 'mpb'],
}

const stationB: Station = {
  id: 'st-2',
  name: 'Radio FIP',
  slug: 'radio-fip',
  country: 'France',
  countryCode: 'FR',
  language: 'french',
  streamUrl: 'https://stream.example.com/fip',
  homepageUrl: null,
  logoUrl: null,
  tags: ['eclectic', 'world'],
}

describe('favorites storage helpers', () => {
  it('parses valid station snapshots and deduplicates by id preserving order', () => {
    const raw = JSON.stringify([stationB, stationA, { ...stationB, name: 'Duplicate FIP' }])
    expect(parseStoredFavorites(raw)).toEqual([stationB, stationA])
  })

  it('drops malformed JSON, non-array payloads, and invalid station records', () => {
    expect(parseStoredFavorites(null)).toEqual([])
    expect(parseStoredFavorites('not-json{')).toEqual([])
    expect(parseStoredFavorites(JSON.stringify({ id: 'st-1' }))).toEqual([])

    const mixed = JSON.stringify([
      null,
      'string-item',
      { id: '', name: 'Blank Id' },
      { id: 'st-bad', name: '   ' },
      {
        id: 'st-partial',
        name: 'Partial Radio',
        slug: 'partial-radio',
        country: 123,
        tags: ['rock', 42, null],
      },
    ])

    expect(parseStoredFavorites(mixed)).toEqual([
      {
        id: 'st-partial',
        name: 'Partial Radio',
        slug: 'partial-radio',
        country: null,
        countryCode: null,
        language: null,
        streamUrl: null,
        homepageUrl: null,
        logoUrl: null,
        tags: ['rock'],
      },
    ])
  })

  it('reads and writes safely through a storage interface and degrades gracefully on errors', () => {
    const store = new Map<string, string>()
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
    }

    expect(writeFavoritesToStorage([stationA], mockStorage)).toBe(true)
    expect(store.has(FAVORITES_STORAGE_KEY)).toBe(true)
    expect(readFavoritesFromStorage(mockStorage)).toEqual([stationA])

    const throwingStorage = {
      getItem: vi.fn(() => {
        throw new Error('SecurityError')
      }),
      setItem: vi.fn(() => {
        throw new Error('QuotaExceededError')
      }),
    }

    expect(readFavoritesFromStorage(throwingStorage)).toEqual([])
    expect(writeFavoritesToStorage([stationA], throwingStorage)).toBe(false)
    expect(readFavoritesFromStorage(null)).toEqual([])
    expect(writeFavoritesToStorage([stationA], null)).toBe(false)
  })
})

describe('filterFavoriteStations', () => {
  const favorites = [stationA, stationB]

  it('returns the original array reference when query is empty or whitespace', () => {
    expect(filterFavoriteStations(favorites, '')).toBe(favorites)
    expect(filterFavoriteStations(favorites, '   ')).toBe(favorites)
  })

  it('matches case-insensitively across name, country, and tags', () => {
    expect(filterFavoriteStations(favorites, 'nova')).toEqual([stationA])
    expect(filterFavoriteStations(favorites, 'FRANCE')).toEqual([stationB])
    expect(filterFavoriteStations(favorites, 'MPB')).toEqual([stationA])
    expect(filterFavoriteStations(favorites, 'eclec')).toEqual([stationB])
    expect(filterFavoriteStations(favorites, 'classical')).toEqual([])
  })
})
