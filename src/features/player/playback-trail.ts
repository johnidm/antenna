import { type Station, sanitizeStation } from '@/domain/station'

/**
 * Per-tab, chronological list of the stations that were played (oldest first), used by
 * the Previous control. Unlike the "recently played" history, it is not reordered or
 * de-duplicated on replay, so Previous can keep stepping back instead of bouncing
 * between the last two stations.
 */
const PLAYBACK_TRAIL_STORAGE_KEY = 'antenna:trail:v1'
export const MAX_TRAIL_ITEMS = 50

/** Appends a played station; replaying the newest one only refreshes its data. */
export function appendToTrail(trail: readonly Station[], station: Station): Station[] {
  const base = trail.at(-1)?.id === station.id ? trail.slice(0, -1) : trail
  return [...base, station].slice(-MAX_TRAIL_ITEMS)
}

/** Index of the most recently played station other than the current one that can be played. */
export function findPreviousInTrail(
  trail: readonly Station[],
  currentStationId: string,
  isOffline: (stationId: string) => boolean,
): number {
  return trail.findLastIndex((station) => station.id !== currentStationId && !isOffline(station.id))
}

export function parsePlaybackTrail(raw: string | null): Station[] {
  if (!raw) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }

  if (!Array.isArray(parsed)) return []

  return parsed
    .map(sanitizeStation)
    .filter((station): station is Station => Boolean(station?.streamUrl))
    .slice(-MAX_TRAIL_ITEMS)
}

function getDefaultStorage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function readPlaybackTrail(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage(),
): Station[] {
  if (!storage) return []
  try {
    return parsePlaybackTrail(storage.getItem(PLAYBACK_TRAIL_STORAGE_KEY))
  } catch {
    return []
  }
}

export function writePlaybackTrail(
  trail: readonly Station[],
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage(),
): boolean {
  if (!storage) return false
  try {
    storage.setItem(PLAYBACK_TRAIL_STORAGE_KEY, JSON.stringify(trail))
    return true
  } catch {
    return false
  }
}
