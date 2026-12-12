import { describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'
import {
  filterHistoryStations,
  HISTORY_STORAGE_KEY,
  type HistoryEntry,
  MAX_HISTORY_ITEMS,
  parseStoredHistory,
  readHistoryFromStorage,
  writeHistoryToStorage,
} from '@/features/history/storage'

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

const entryA: HistoryEntry = { station: stationA, playedAt: 1000 }
const entryB: HistoryEntry = { station: stationB, playedAt: 2000 }

describe('history storage helpers', () => {
  it('parses valid history entries and deduplicates by station id preserving order', () => {
    const raw = JSON.stringify([
      entryB,
      entryA,
      { station: stationB, playedAt: 3000, extra: 'ignored' },
    ])
    expect(parseStoredHistory(raw)).toEqual([entryB, entryA])
  })

  it('drops malformed JSON, non-array payloads, and invalid entries', () => {
    expect(parseStoredHistory(null)).toEqual([])
    expect(parseStoredHistory('not-json{')).toEqual([])
    expect(parseStoredHistory(JSON.stringify({ station: stationA }))).toEqual([])

    const mixed = JSON.stringify([
      null,
      'string-item',
      { station: { id: '', name: 'Blank Id' }, playedAt: 1 },
      { station: stationA, playedAt: 'not-a-number' },
      { station: { id: 'st-bad', name: '   ' }, playedAt: 1 },
      {
        station: {
          id: 'st-partial',
          name: 'Partial Radio',
          slug: 'partial-radio',
          country: 123,
          tags: ['rock', 42, null],
        },
        playedAt: 500,
      },
    ])

    expect(parseStoredHistory(mixed)).toEqual([
      {
        station: {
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
        playedAt: 500,
      },
    ])
  })

  it('caps parsed entries at MAX_HISTORY_ITEMS', () => {
    const entries = Array.from({ length: MAX_HISTORY_ITEMS + 5 }, (_, i) => ({
      station: { ...stationA, id: `st-${i}` },
      playedAt: i,
    }))
    expect(parseStoredHistory(JSON.stringify(entries))).toHaveLength(MAX_HISTORY_ITEMS)
  })

  it('reads and writes safely through a storage interface and degrades gracefully on errors', () => {
    const store = new Map<string, string>()
    const mockStorage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
    }

    expect(writeHistoryToStorage([entryA], mockStorage)).toBe(true)
    expect(store.has(HISTORY_STORAGE_KEY)).toBe(true)
    expect(readHistoryFromStorage(mockStorage)).toEqual([entryA])

    const throwingStorage = {
      getItem: vi.fn(() => {
        throw new Error('SecurityError')
      }),
      setItem: vi.fn(() => {
        throw new Error('QuotaExceededError')
      }),
    }

    expect(readHistoryFromStorage(throwingStorage)).toEqual([])
    expect(writeHistoryToStorage([entryA], throwingStorage)).toBe(false)
    expect(readHistoryFromStorage(null)).toEqual([])
    expect(writeHistoryToStorage([entryA], null)).toBe(false)
  })
})

describe('filterHistoryStations', () => {
  const history = [entryA, entryB]

  it('returns stations unfiltered when query is empty or whitespace', () => {
    expect(filterHistoryStations(history, '')).toEqual([stationA, stationB])
    expect(filterHistoryStations(history, '   ')).toEqual([stationA, stationB])
  })

  it('matches case-insensitively across name, country, and tags', () => {
    expect(filterHistoryStations(history, 'nova')).toEqual([stationA])
    expect(filterHistoryStations(history, 'FRANCE')).toEqual([stationB])
    expect(filterHistoryStations(history, 'MPB')).toEqual([stationA])
    expect(filterHistoryStations(history, 'eclec')).toEqual([stationB])
    expect(filterHistoryStations(history, 'classical')).toEqual([])
  })
})
