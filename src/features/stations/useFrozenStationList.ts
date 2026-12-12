import { useEffect, useRef } from 'react'
import type { Station } from '@/domain/station'
import {
  createFrozenStationList,
  createLocalStationList,
  type FrozenStationList,
} from '@/features/stations/local-station-list'
import type { StationList } from '@/features/stations/station-list'

const EMPTY: StationList = createLocalStationList([])

/**
 * While `active`, one Recently Played list whose order was captured when the view opened.
 */
export function useFrozenStationList(active: boolean, items: readonly Station[]): StationList {
  const listRef = useRef<FrozenStationList | null>(null)
  if (!active) {
    listRef.current = null
  } else if (!listRef.current) {
    listRef.current = createFrozenStationList(items)
  }

  const list = listRef.current

  useEffect(() => {
    if (!active || !list) return
    list.setItems(items)
  }, [active, items, list])

  return list ?? EMPTY
}
