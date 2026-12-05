import { type Station, sanitizeStation } from '@/domain/station'

export const FAVORITES_STORAGE_KEY = 'antenna:favorites:v1'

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
