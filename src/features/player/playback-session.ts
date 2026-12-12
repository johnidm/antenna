import { type Station, sanitizeStation } from '@/domain/station'
import {
  appendToTrail,
  MAX_TRAIL_ITEMS,
  PLAYBACK_TRAIL_STORAGE_KEY,
  parsePlaybackTrail,
} from '@/features/player/playback-trail'
import type { StreamStatus } from '@/features/player/stream-status-store'

/**
 * Per-tab record of the playback session: the station, whether it should be playing,
 * the trail, and stations whose streams failed. A reload reads it back.
 */
export const PLAYBACK_SESSION_STORAGE_KEY = 'antenna:playback:v1'

export type PlaybackSession = {
  station: Station | null
  playing: boolean
  trail: Station[]
  offlineStationIds: string[]
}

export type PlaybackSessionSnapshot = {
  station: Station | null
  playing: boolean
  trail: readonly Station[]
  offlineStationIds: ReadonlySet<string>
}

const EMPTY_OFFLINE: ReadonlySet<string> = new Set()

const EMPTY_SNAPSHOT: PlaybackSessionSnapshot = Object.freeze({
  station: null,
  playing: false,
  trail: Object.freeze([]),
  offlineStationIds: EMPTY_OFFLINE,
})

let snapshot: PlaybackSessionSnapshot = EMPTY_SNAPSHOT
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

function commit(next: PlaybackSessionSnapshot): void {
  snapshot = next
  persist()
  emit()
}

export function subscribePlaybackSession(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getPlaybackSessionSnapshot(): PlaybackSessionSnapshot {
  return snapshot
}

export function getPlaybackSessionServerSnapshot(): PlaybackSessionSnapshot {
  return EMPTY_SNAPSHOT
}

/** Drops the in-memory session. Tests use this between cases. */
export function resetPlaybackSession(): void {
  if (snapshot === EMPTY_SNAPSHOT) return
  snapshot = EMPTY_SNAPSHOT
  emit()
}

export function isStationOffline(stationId: string): boolean {
  return snapshot.offlineStationIds.has(stationId)
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

function getDefaultStorage(): StorageLike | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

function playableTrail(raw: unknown): Station[] {
  if (!Array.isArray(raw)) return []
  return raw
    .map(sanitizeStation)
    .filter((station): station is Station => Boolean(station?.streamUrl))
    .slice(-MAX_TRAIL_ITEMS)
}

export function parsePlaybackSession(raw: string | null): PlaybackSession | null {
  if (!raw) return null

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null

  const record = parsed as Record<string, unknown>
  const station = sanitizeStation(record.station)
  const playable = station?.streamUrl ? station : null
  const trail = playableTrail(record.trail)
  const offlineStationIds = Array.isArray(record.offlineStationIds)
    ? record.offlineStationIds.filter((id): id is string => typeof id === 'string')
    : []

  if (!playable && trail.length === 0 && offlineStationIds.length === 0) return null

  return {
    station: playable,
    playing: record.playing === true && Boolean(playable),
    trail,
    offlineStationIds,
  }
}

function readLegacyTrail(storage: Pick<Storage, 'getItem'>): Station[] {
  try {
    return parsePlaybackTrail(storage.getItem(PLAYBACK_TRAIL_STORAGE_KEY))
  } catch {
    return []
  }
}

export function readPlaybackSession(
  storage: StorageLike | null = getDefaultStorage(),
): PlaybackSession | null {
  if (!storage) return null
  try {
    const parsed = parsePlaybackSession(storage.getItem(PLAYBACK_SESSION_STORAGE_KEY))
    const legacyTrail = readLegacyTrail(storage)
    if (!parsed) {
      if (legacyTrail.length === 0) return null
      return { station: null, playing: false, trail: legacyTrail, offlineStationIds: [] }
    }
    if (parsed.trail.length === 0 && legacyTrail.length > 0) {
      return { ...parsed, trail: legacyTrail }
    }
    return parsed
  } catch {
    return null
  }
}

export function writePlaybackSession(
  session: PlaybackSession,
  storage: StorageLike | null = getDefaultStorage(),
): boolean {
  if (!storage) return false
  try {
    storage.setItem(PLAYBACK_SESSION_STORAGE_KEY, JSON.stringify(session))
    return true
  } catch {
    return false
  }
}

export function clearPlaybackSession(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return
  try {
    storage.removeItem(PLAYBACK_SESSION_STORAGE_KEY)
  } catch {
    // Storage unavailable (privacy mode, quota); nothing to clear.
  }
}

function persist(storage: StorageLike | null = getDefaultStorage()): void {
  const { station, playing, trail, offlineStationIds } = snapshot
  if (!station && trail.length === 0 && offlineStationIds.size === 0) {
    clearPlaybackSession(storage)
    return
  }
  writePlaybackSession(
    {
      station,
      playing,
      trail: [...trail],
      offlineStationIds: [...offlineStationIds],
    },
    storage,
  )
}

/** Replace the in-memory session with what storage currently holds. */
export function restorePlaybackSession(
  storage: StorageLike | null = getDefaultStorage(),
): PlaybackSession | null {
  const record = readPlaybackSession(storage)
  snapshot = record
    ? {
        station: record.station,
        playing: record.playing,
        trail: record.trail,
        offlineStationIds: new Set(record.offlineStationIds),
      }
    : EMPTY_SNAPSHOT
  emit()
  return record
}

/** The station to bring back, and whether playback should resume. Keeps the trail. */
export function syncPlayback(station: Station | null, playing: boolean): void {
  const nextPlaying = Boolean(station) && playing
  if (snapshot.station === station && snapshot.playing === nextPlaying) return
  commit({ ...snapshot, station, playing: nextPlaying })
}

/** The listener started this station. It becomes the end of the trail. */
export function recordPlayed(station: Station): void {
  commit({
    ...snapshot,
    station,
    playing: true,
    trail: appendToTrail(snapshot.trail, station),
  })
}

/** Drop stations played after `endIndex`, so Previous keeps walking backward. */
export function rewindTrail(endIndex: number): void {
  commit({ ...snapshot, trail: snapshot.trail.slice(0, endIndex + 1) })
}

/** Remember a failed stream, and forget it once that station plays. */
export function noteStreamStatus(stationId: string | null, status: StreamStatus): void {
  if (!stationId) return
  const current = snapshot.offlineStationIds
  if (status === 'offline') {
    if (current.has(stationId)) return
    const offlineStationIds = new Set(current)
    offlineStationIds.add(stationId)
    commit({ ...snapshot, offlineStationIds })
    return
  }
  if (status === 'online' && current.has(stationId)) {
    const offlineStationIds = new Set(current)
    offlineStationIds.delete(stationId)
    commit({ ...snapshot, offlineStationIds })
  }
}
