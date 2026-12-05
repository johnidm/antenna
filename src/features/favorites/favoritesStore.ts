import type { Station } from '@/domain/station'
import {
  FAVORITES_STORAGE_KEY,
  parseStoredFavorites,
  readFavoritesFromStorage,
  writeFavoritesToStorage,
} from '@/features/favorites/storage'
import { createPersistedStore } from '@/features/shared/persistedStore'

type FavoritesSnapshot = {
  items: Station[]
  ids: ReadonlySet<string>
}

const EMPTY_SNAPSHOT: FavoritesSnapshot = Object.freeze({
  items: [],
  ids: new Set<string>(),
})

function buildSnapshot(items: Station[]): FavoritesSnapshot {
  if (items.length === 0) return EMPTY_SNAPSHOT
  return {
    items,
    ids: new Set(items.map((station) => station.id)),
  }
}

const store = createPersistedStore<Station, FavoritesSnapshot>({
  storageKey: FAVORITES_STORAGE_KEY,
  emptySnapshot: EMPTY_SNAPSHOT,
  buildSnapshot,
  readFromStorage: readFavoritesFromStorage,
  parseStored: parseStoredFavorites,
})

export const subscribeFavorites = store.subscribe
export const getFavoritesSnapshot = store.getSnapshot
export const getFavoritesServerSnapshot = store.getServerSnapshot

export function toggleFavoriteStation(station: Station): void {
  const current = store.getSnapshot()
  const exists = current.ids.has(station.id)
  const nextItems = exists
    ? current.items.filter((item) => item.id !== station.id)
    : [station, ...current.items.filter((item) => item.id !== station.id)]

  writeFavoritesToStorage(nextItems)
  store.setItems(nextItems)
}

export function syncFavoritesFromStorage(): void {
  store.sync()
}
