import { type Station, sanitizeStation } from '@/domain/station'

/**
 * Per-tab record of what the player was doing, kept in `sessionStorage` so a page reload
 * can bring the same station back (and resume it if it was playing).
 */
export const PLAYBACK_SESSION_STORAGE_KEY = 'antenna:playback:v1'

export type PlaybackSession = {
  station: Station
  playing: boolean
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
  if (!station?.streamUrl) return null

  return { station, playing: record.playing === true }
}

function getDefaultStorage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.sessionStorage
  } catch {
    return null
  }
}

export function readPlaybackSession(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage(),
): PlaybackSession | null {
  if (!storage) return null
  try {
    return parsePlaybackSession(storage.getItem(PLAYBACK_SESSION_STORAGE_KEY))
  } catch {
    return null
  }
}

export function writePlaybackSession(
  session: PlaybackSession,
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage(),
): boolean {
  if (!storage) return false
  try {
    storage.setItem(PLAYBACK_SESSION_STORAGE_KEY, JSON.stringify(session))
    return true
  } catch {
    return false
  }
}

export function clearPlaybackSession(
  storage: Pick<Storage, 'removeItem'> | null = getDefaultStorage(),
): void {
  if (!storage) return
  try {
    storage.removeItem(PLAYBACK_SESSION_STORAGE_KEY)
  } catch {
    // Storage unavailable (privacy mode, quota); nothing to clear.
  }
}
