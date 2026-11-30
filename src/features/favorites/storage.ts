import type { Station } from '@/domain/station'

export const FAVORITES_STORAGE_KEY = 'antenna:favorites:v1'

function toNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function sanitizeStation(raw: unknown): Station | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return null
  }

  const record = raw as Record<string, unknown>
  if (typeof record.id !== 'string' || typeof record.name !== 'string') {
    return null
  }

  const id = record.id.trim()
  const name = record.name.trim()
  if (!id || !name) {
    return null
  }

  const tags = Array.isArray(record.tags)
    ? record.tags.filter((tag): tag is string => typeof tag === 'string')
    : []

  return {
    id,
    name,
    country: toNullableString(record.country),
    countryCode: toNullableString(record.countryCode),
    language: toNullableString(record.language),
    streamUrl: toNullableString(record.streamUrl),
    homepageUrl: toNullableString(record.homepageUrl),
    logoUrl: toNullableString(record.logoUrl),
    tags,
  }
}

export function parseStoredFavorites(raw: string | null): Station[] {
  if (!raw) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }

  if (!Array.isArray(parsed)) return []

  const seen = new Set<string>()
  const stations: Station[] = []

  for (const item of parsed) {
    const station = sanitizeStation(item)
    if (!station || seen.has(station.id)) continue
    seen.add(station.id)
    stations.push(station)
  }

  return stations
}

function getDefaultStorage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readFavoritesFromStorage(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage(),
): Station[] {
  if (!storage) return []
  try {
    return parseStoredFavorites(storage.getItem(FAVORITES_STORAGE_KEY))
  } catch {
    return []
  }
}

export function writeFavoritesToStorage(
  stations: readonly Station[],
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage(),
): boolean {
  if (!storage) return false
  try {
    storage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(stations))
    return true
  } catch {
    return false
  }
}

export function filterFavoriteStations(stations: Station[], query: string): Station[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return stations

  return stations.filter((station) => {
    if (station.name.toLowerCase().includes(normalized)) return true
    if (station.country?.toLowerCase().includes(normalized)) return true
    return station.tags.some((tag) => tag.toLowerCase().includes(normalized))
  })
}
