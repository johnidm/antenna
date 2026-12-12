import { useSyncExternalStore } from 'react'
import type { Station } from '@/domain/station'
import { type StationPlayback, stationPlayback } from '@/features/player/station-playback'
import {
  getStreamStatusServerSnapshot,
  getStreamStatusSnapshot,
  resolveStationStreamStatus,
  type StreamFailureReason,
  type StreamStatusSnapshot,
  subscribeStreamStatus,
} from '@/features/player/stream-status-store'

export function useStreamStatusSnapshot(): StreamStatusSnapshot {
  return useSyncExternalStore(
    subscribeStreamStatus,
    getStreamStatusSnapshot,
    getStreamStatusServerSnapshot,
  )
}

/** How one station is playing right now, by the shared rule. */
export function useStationPlayback(station: Pick<Station, 'id' | 'streamUrl'>): StationPlayback & {
  failureReason: StreamFailureReason | null
} {
  const snapshot = useStreamStatusSnapshot()
  const playback = stationPlayback(
    station,
    resolveStationStreamStatus(snapshot, station.id, Boolean(station.streamUrl)),
  )
  const failureReason =
    snapshot.activeStationId === station.id && playback.state === 'offline'
      ? snapshot.activeFailureReason
      : null

  return { ...playback, failureReason }
}
