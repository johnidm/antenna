import { useSyncExternalStore } from 'react'
import {
  getStreamStatusServerSnapshot,
  getStreamStatusSnapshot,
  resolveStationStreamStatus,
  type StreamFailureReason,
  type StreamStatus,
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

export function useStationStreamStatus(
  stationId: string,
  hasStreamUrl: boolean,
): {
  status: StreamStatus
  isActive: boolean
  failureReason: StreamFailureReason | null
} {
  const snapshot = useStreamStatusSnapshot()
  const isActive = snapshot.activeStationId === stationId
  const status = resolveStationStreamStatus(snapshot, stationId, hasStreamUrl)
  const failureReason = isActive && status === 'offline' ? snapshot.activeFailureReason : null

  return { status, isActive, failureReason }
}
