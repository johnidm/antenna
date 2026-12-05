import type { Station } from '@/domain/station'
import {
  HISTORY_STORAGE_KEY,
  type HistoryEntry,
  MAX_HISTORY_ITEMS,
  parseStoredHistory,
  readHistoryFromStorage,
  writeHistoryToStorage,
} from '@/features/history/storage'
import { createPersistedStore } from '@/features/shared/persistedStore'

type HistorySnapshot = {
  items: HistoryEntry[]
}

const EMPTY_SNAPSHOT: HistorySnapshot = Object.freeze({
  items: [],
})

function buildSnapshot(items: HistoryEntry[]): HistorySnapshot {
  if (items.length === 0) return EMPTY_SNAPSHOT
  return { items }
}

const store = createPersistedStore<HistoryEntry, HistorySnapshot>({
  storageKey: HISTORY_STORAGE_KEY,
  emptySnapshot: EMPTY_SNAPSHOT,
  buildSnapshot,
  readFromStorage: readHistoryFromStorage,
  parseStored: parseStoredHistory,
})

export const subscribeHistory = store.subscribe
export const getHistorySnapshot = store.getSnapshot
export const getHistoryServerSnapshot = store.getServerSnapshot

export function recordStationPlayed(station: Station): void {
  const current = store.getSnapshot()
  const nextItems = [
    { station, playedAt: Date.now() },
    ...current.items.filter((entry) => entry.station.id !== station.id),
  ].slice(0, MAX_HISTORY_ITEMS)

  writeHistoryToStorage(nextItems)
  store.setItems(nextItems)
}

export function syncHistoryFromStorage(): void {
  store.sync()
}
