import type { Station } from '@/domain/station'
import {
  FAVORITES_STORAGE_KEY,
  parseStoredFavorites,
  readFavoritesFromStorage,
  writeFavoritesToStorage,
} from '@/features/favorites/storage'

type FavoritesSnapshot = {
  items: Station[]
  ids: ReadonlySet<string>
}

const EMPTY_SNAPSHOT: FavoritesSnapshot = Object.freeze({
  items: [],
  ids: new Set<string>(),
})

const listeners = new Set<() => void>()
let hydrated = false
let snapshot: FavoritesSnapshot = EMPTY_SNAPSHOT
let storageListenerAttached = false

function buildSnapshot(items: Station[]): FavoritesSnapshot {
  if (items.length === 0) return EMPTY_SNAPSHOT
  return {
    items,
    ids: new Set(items.map((station) => station.id)),
  }
}

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

function ensureHydrated(): void {
  if (hydrated || typeof window === 'undefined') return
  hydrated = true
  snapshot = buildSnapshot(readFavoritesFromStorage())
}

function handleStorageEvent(event: StorageEvent): void {
  if (event.key !== null && event.key !== FAVORITES_STORAGE_KEY) return
  hydrated = true
  snapshot =
    event.key === null ? EMPTY_SNAPSHOT : buildSnapshot(parseStoredFavorites(event.newValue))
  notify()
}

function attachStorageListener(): void {
  if (storageListenerAttached || typeof window === 'undefined') return
  window.addEventListener('storage', handleStorageEvent)
  storageListenerAttached = true
}

function detachStorageListener(): void {
  if (!storageListenerAttached || typeof window === 'undefined') return
  window.removeEventListener('storage', handleStorageEvent)
  storageListenerAttached = false
}

export function subscribeFavorites(listener: () => void): () => void {
  ensureHydrated()
  listeners.add(listener)
  attachStorageListener()

  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      detachStorageListener()
    }
  }
}

export function getFavoritesSnapshot(): FavoritesSnapshot {
  ensureHydrated()
  return snapshot
}

export function getFavoritesServerSnapshot(): FavoritesSnapshot {
  return EMPTY_SNAPSHOT
}

export function toggleFavoriteStation(station: Station): void {
  ensureHydrated()
  const exists = snapshot.ids.has(station.id)
  const nextItems = exists
    ? snapshot.items.filter((item) => item.id !== station.id)
    : [station, ...snapshot.items.filter((item) => item.id !== station.id)]

  snapshot = buildSnapshot(nextItems)
  writeFavoritesToStorage(nextItems)
  notify()
}

export function syncFavoritesFromStorage(): void {
  hydrated = typeof window !== 'undefined'
  snapshot = hydrated ? buildSnapshot(readFavoritesFromStorage()) : EMPTY_SNAPSHOT
  notify()
}
