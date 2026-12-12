// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'
import { HISTORY_STORAGE_KEY, MAX_HISTORY_ITEMS } from '@/features/history/storage'
import {
  getHistoryServerSnapshot,
  getHistorySnapshot,
  recordStationPlayed,
  subscribeHistory,
  syncHistoryFromStorage,
} from '@/features/history/store'

const stationA: Station = {
  id: 'st-a',
  name: 'Alpha FM',
  slug: 'alpha-fm',
  country: 'Brazil',
  countryCode: 'BR',
  language: 'portuguese',
  streamUrl: 'https://stream.example.com/alpha',
  homepageUrl: 'https://alpha.example.com',
  logoUrl: null,
  tags: ['jazz'],
}

const stationB: Station = {
  id: 'st-b',
  name: 'Beta Radio',
  slug: 'beta-radio',
  country: 'Japan',
  countryCode: 'JP',
  language: 'japanese',
  streamUrl: 'https://stream.example.com/beta',
  homepageUrl: null,
  logoUrl: null,
  tags: ['ambient'],
}

describe('historyStore', () => {
  beforeEach(() => {
    window.localStorage.clear()
    syncHistoryFromStorage()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    syncHistoryFromStorage()
  })

  it('records played stations in most-recently-played order without duplicates', () => {
    recordStationPlayed(stationA)
    recordStationPlayed(stationB)

    const snap = getHistorySnapshot()
    expect(snap.items.map((entry) => entry.station)).toEqual([stationB, stationA])

    const persisted = JSON.parse(window.localStorage.getItem(HISTORY_STORAGE_KEY) ?? '[]')
    expect(persisted.map((entry: { station: Station }) => entry.station)).toEqual([
      stationB,
      stationA,
    ])

    // Replaying an existing station bumps it to the front instead of duplicating it
    recordStationPlayed(stationA)
    expect(getHistorySnapshot().items.map((entry) => entry.station)).toEqual([stationA, stationB])
  })

  it('caps stored history at MAX_HISTORY_ITEMS, dropping the oldest entries', () => {
    for (let i = 0; i < MAX_HISTORY_ITEMS + 5; i++) {
      recordStationPlayed({ ...stationA, id: `st-${i}` })
    }

    const snap = getHistorySnapshot()
    expect(snap.items).toHaveLength(MAX_HISTORY_ITEMS)
    expect(snap.items[0]?.station.id).toBe(`st-${MAX_HISTORY_ITEMS + 4}`)
  })

  it('hydrates previously stored history across reloads', () => {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify([
        { station: stationA, playedAt: 1 },
        { station: stationB, playedAt: 2 },
      ]),
    )
    syncHistoryFromStorage()

    expect(getHistorySnapshot().items.map((entry) => entry.station)).toEqual([stationA, stationB])
  })

  it('provides a stable empty server snapshot for SSR', () => {
    recordStationPlayed(stationA)
    const serverSnap = getHistoryServerSnapshot()
    expect(serverSnap.items).toEqual([])
    expect(getHistoryServerSnapshot()).toBe(serverSnap)
  })

  it('synchronizes across tabs on storage events and ignores unrelated keys', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeHistory(listener)

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'unrelated-key',
        newValue: 'ignored',
      }),
    )
    expect(listener).not.toHaveBeenCalled()

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: HISTORY_STORAGE_KEY,
        newValue: JSON.stringify([{ station: stationB, playedAt: 1 }]),
      }),
    )
    expect(listener).toHaveBeenCalledTimes(1)
    expect(getHistorySnapshot().items.map((entry) => entry.station)).toEqual([stationB])

    // Clearing storage in another tab (key === null) resets to empty
    window.dispatchEvent(new StorageEvent('storage', { key: null }))
    expect(listener).toHaveBeenCalledTimes(2)
    expect(getHistorySnapshot().items).toEqual([])

    unsubscribe()
  })

  it('keeps working in memory when localStorage throws on write', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })

    expect(() => recordStationPlayed(stationA)).not.toThrow()
    expect(getHistorySnapshot().items.map((entry) => entry.station)).toEqual([stationA])
  })
})
