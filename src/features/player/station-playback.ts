import type { Station } from '@/domain/station'
import type { StreamStatus } from '@/features/player/stream-status-store'

export type PlaybackState = 'unavailable' | 'offline' | 'connecting' | 'playing' | 'idle'

export type StationPlayback = {
  state: PlaybackState
  /** What pressing the station's play control will do; null when it cannot be pressed. */
  action: 'play' | 'pause' | 'retry' | null
}

const BY_STATUS: Record<StreamStatus, StationPlayback> = {
  idle: { state: 'idle', action: 'play' },
  buffering: { state: 'connecting', action: 'pause' },
  reconnecting: { state: 'connecting', action: 'pause' },
  online: { state: 'playing', action: 'pause' },
  offline: { state: 'offline', action: 'retry' },
}

/** The one rule for how a station is playing. `status` is the stream status for that station. */
export function stationPlayback(
  station: Pick<Station, 'streamUrl'>,
  status: StreamStatus,
): StationPlayback {
  if (!station.streamUrl) return { state: 'unavailable', action: null }
  return BY_STATUS[status]
}
