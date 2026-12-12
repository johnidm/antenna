// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'
import { FAVORITES_STORAGE_KEY } from '@/features/favorites/storage'
import {
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  subscribeFavorites,
  syncFavoritesFromStorage,
  toggleFavoriteStation,
} from '@/features/favorites/store'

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

describe('favoritesStore', () => {
  beforeEach(() => {
    window.localStorage.clear()
    syncFavoritesFromStorage()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    syncFavoritesFromStorage()
  })

  it('persists toggled favorites in most-recently-added order without duplicates', () => {
    toggleFavoriteStation(stationA)
    toggleFavoriteStation(stationB)

    const snap = getFavoritesSnapshot()
    expect(snap.items).toEqual([stationB, stationA])
    expect(snap.ids.has('st-a')).toBe(true)
    expect(snap.ids.has('st-b')).toBe(true)

    const persisted = JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '[]')
    expect(persisted).toEqual([stationB, stationA])

    // Toggling an existing favorite removes it
    toggleFavoriteStation(stationA)
    expect(getFavoritesSnapshot().items).toEqual([stationB])
    expect(getFavoritesSnapshot().ids.has('st-a')).toBe(false)
  })

  it('hydrates previously stored favorites across reloads', () => {
    window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([stationA, stationB]))
    syncFavoritesFromStorage()

    expect(getFavoritesSnapshot().items).toEqual([stationA, stationB])
    expect(getFavoritesSnapshot().ids.has('st-b')).toBe(true)
  })

  it('provides a stable empty server snapshot for SSR', () => {
    toggleFavoriteStation(stationA)
    const serverSnap = getFavoritesServerSnapshot()
    expect(serverSnap.items).toEqual([])
    expect(serverSnap.ids.size).toBe(0)
    expect(getFavoritesServerSnapshot()).toBe(serverSnap)
  })

  it('synchronizes across tabs on storage events and ignores unrelated keys', () => {
    const listener = vi.fn()
    const unsubscribe = subscribeFavorites(listener)

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'unrelated-key',
        newValue: 'ignored',
      }),
    )
    expect(listener).not.toHaveBeenCalled()

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: FAVORITES_STORAGE_KEY,
        newValue: JSON.stringify([stationB]),
      }),
    )
    expect(listener).toHaveBeenCalledTimes(1)
    expect(getFavoritesSnapshot().items).toEqual([stationB])

    // Clearing storage in another tab (key === null) resets to empty
    window.dispatchEvent(new StorageEvent('storage', { key: null }))
    expect(listener).toHaveBeenCalledTimes(2)
    expect(getFavoritesSnapshot().items).toEqual([])

    unsubscribe()
  })

  it('keeps working in memory when localStorage throws on write', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError')
    })

    expect(() => toggleFavoriteStation(stationA)).not.toThrow()
    expect(getFavoritesSnapshot().items).toEqual([stationA])
    expect(getFavoritesSnapshot().ids.has('st-a')).toBe(true)
  })
})
