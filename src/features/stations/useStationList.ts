import { useEffect, useSyncExternalStore } from 'react'
import type { FetchStationsInput } from '@/domain/station'
import type { StationList, StationListSnapshot } from '@/features/stations/station-list'
import { fetchStations } from '@/functions/stations.functions'

const NO_LIST: StationListSnapshot = Object.freeze({
  items: [],
  hasMore: false,
  loading: false,
  loadingMore: false,
  error: null,
})

const subscribeToNothing = () => () => {}

export const fetchStationPage = (data: FetchStationsInput) => fetchStations({ data })

/** Subscribes to a station list, loading its first page if it has none. */
export function useStationList(list: StationList | null): StationListSnapshot {
  const getSnapshot = list ? list.getSnapshot : () => NO_LIST
  const snapshot = useSyncExternalStore(
    list ? list.subscribe : subscribeToNothing,
    getSnapshot,
    getSnapshot,
  )

  useEffect(() => {
    void list?.load()
  }, [list])

  return snapshot
}
