import type { Station } from '@/domain/station'
import type { StationList, StationListSnapshot } from '@/features/stations/station-list'

function snapshotOf(items: readonly Station[]): StationListSnapshot {
  return {
    items: [...items],
    hasMore: false,
    loading: false,
    loadingMore: false,
    error: null,
  }
}

/**
 * A station list that is already complete: Favorites, or any other fixed set.
 * `load` and `loadMore` do nothing.
 */
export function createLocalStationList(items: readonly Station[]): StationList {
  const snapshot = snapshotOf(items)
  return {
    randomSample: false,
    subscribe: () => () => {},
    getSnapshot: () => snapshot,
    async load() {},
    async loadMore() {},
  }
}

export type FrozenStationList = StationList & {
  /** Replaces the stations, keeping the order from the first call. */
  setItems: (items: readonly Station[]) => void
}

/**
 * Recently Played while that browse view is open. The first stations set the order;
 * later updates keep that order so playing one does not jump it to the top.
 * Stations that were not in the first set come first.
 */
export function createFrozenStationList(initial: readonly Station[]): FrozenStationList {
  let order: readonly string[] | null = null
  let snapshot = snapshotOf([])
  const listeners = new Set<() => void>()

  const publish = (items: readonly Station[]) => {
    if (!order) order = items.map((station) => station.id)
    const next = orderStations(items, order)
    const prev = snapshot.items
    if (prev.length === next.length && prev.every((station, index) => station === next[index])) {
      return
    }
    snapshot = snapshotOf(next)
    for (const listener of listeners) listener()
  }

  publish(initial)

  return {
    randomSample: false,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => snapshot,
    async load() {},
    async loadMore() {},
    setItems: publish,
  }
}

function orderStations(items: readonly Station[], order: readonly string[]): Station[] {
  const orderIndex = new Map(order.map((id, index) => [id, index]))
  return [...items].sort((a, b) => {
    const indexA = orderIndex.get(a.id)
    const indexB = orderIndex.get(b.id)
    if (indexA === undefined && indexB === undefined) return 0
    if (indexA === undefined) return -1
    if (indexB === undefined) return 1
    return indexA - indexB
  })
}
