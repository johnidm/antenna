import { type NowPlayingResponse, parseNowPlaying } from '@/domain/now-playing'
import { fetchIcyMetadata } from '@/server/icy.server'
import { getStationById } from '@/server/repositories/stations.server'

const SUPPORTED_TTL_MS = 15_000
const UNSUPPORTED_TTL_MS = 30_000
const TRANSIENT_TTL_MS = 5_000
const MAX_CACHE_ENTRIES = 500

type CacheEntry = {
  value: NowPlayingResponse
  expiresAt: number
}

const cache = new Map<string, CacheEntry>()
const inFlight = new Map<string, Promise<NowPlayingResponse | null>>()

function readCache(stationId: string, now: number): NowPlayingResponse | undefined {
  const entry = cache.get(stationId)
  if (!entry) return undefined
  if (entry.expiresAt <= now) {
    cache.delete(stationId)
    return undefined
  }
  return entry.value
}

function writeCache(stationId: string, value: NowPlayingResponse, now: number): void {
  if (cache.size >= MAX_CACHE_ENTRIES && !cache.has(stationId)) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) {
      cache.delete(oldestKey)
    }
  }

  const ttl = value.supported
    ? SUPPORTED_TTL_MS
    : value.transient
      ? TRANSIENT_TTL_MS
      : UNSUPPORTED_TTL_MS
  cache.set(stationId, {
    value,
    expiresAt: now + ttl,
  })
}

export function clearNowPlayingCache(): void {
  cache.clear()
  inFlight.clear()
}

export async function getStationNowPlaying(stationId: string): Promise<NowPlayingResponse | null> {
  const now = Date.now()
  const cached = readCache(stationId, now)
  if (cached) return cached

  const existing = inFlight.get(stationId)
  if (existing) return existing

  const task = (async (): Promise<NowPlayingResponse | null> => {
    const station = await getStationById(stationId)
    if (!station) {
      return null
    }

    if (!station.streamUrl) {
      const empty: NowPlayingResponse = {
        stationId,
        supported: false,
        nowPlaying: null,
        streamInfo: null,
        transient: false,
      }
      writeCache(stationId, empty, Date.now())
      return empty
    }

    const icy = await fetchIcyMetadata(station.streamUrl)
    const nowPlaying = icy.supported ? parseNowPlaying(icy.rawTitle, station.name) : null
    const result: NowPlayingResponse = {
      stationId,
      supported: icy.supported,
      nowPlaying,
      streamInfo: icy.streamInfo ?? null,
      transient: icy.transient,
    }

    writeCache(stationId, result, Date.now())
    return result
  })()

  inFlight.set(stationId, task)
  try {
    return await task
  } finally {
    inFlight.delete(stationId)
  }
}
