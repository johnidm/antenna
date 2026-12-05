import { type Station, sanitizeStation } from '@/domain/station'

export const HISTORY_STORAGE_KEY = 'antenna:history:v1'
export const MAX_HISTORY_ITEMS = 20

export type HistoryEntry = {
  station: Station
  playedAt: number
}

function sanitizeHistoryEntry(raw: unknown): HistoryEntry | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return null
  }

  const record = raw as Record<string, unknown>
  const station = sanitizeStation(record.station)
  if (!station || typeof record.playedAt !== 'number' || !Number.isFinite(record.playedAt)) {
    return null
  }

  return { station, playedAt: record.playedAt }
}

export function parseStoredHistory(raw: string | null): HistoryEntry[] {
  if (!raw) return []

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return []
  }

  if (!Array.isArray(parsed)) return []

  const seen = new Set<string>()
  const entries: HistoryEntry[] = []

  for (const item of parsed) {
    const entry = sanitizeHistoryEntry(item)
    if (!entry || seen.has(entry.station.id)) continue
    seen.add(entry.station.id)
    entries.push(entry)
    if (entries.length >= MAX_HISTORY_ITEMS) break
  }

  return entries
}

function getDefaultStorage(): Storage | null {
  if (typeof window === 'undefined') return null
  try {
    return window.localStorage
  } catch {
    return null
  }
}

export function readHistoryFromStorage(
  storage: Pick<Storage, 'getItem'> | null = getDefaultStorage(),
): HistoryEntry[] {
  if (!storage) return []
  try {
    return parseStoredHistory(storage.getItem(HISTORY_STORAGE_KEY))
  } catch {
    return []
  }
}

export function writeHistoryToStorage(
  entries: readonly HistoryEntry[],
  storage: Pick<Storage, 'setItem'> | null = getDefaultStorage(),
): boolean {
  if (!storage) return false
  try {
    storage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(entries))
    return true
  } catch {
    return false
  }
}

export function filterHistoryStations(entries: HistoryEntry[], query: string): Station[] {
  const normalized = query.trim().toLowerCase()
  const stations = entries.map((entry) => entry.station)
  if (!normalized) return stations

  return stations.filter((station) => {
    if (station.name.toLowerCase().includes(normalized)) return true
    if (station.country?.toLowerCase().includes(normalized)) return true
    return station.tags.some((tag) => tag.toLowerCase().includes(normalized))
  })
}
