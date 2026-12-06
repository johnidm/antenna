import { InvalidCursorError } from '@/domain/pagination'
import type { CountrySummary, Station, ValidatedFetchStationsInput } from '@/domain/station'
import {
  countStations,
  type GetStationsPaginatedOptions,
  getCountryNameByCode,
  getRandomStation,
  getRandomStations,
  getRelatedStations,
  getStationById,
  getStationsPaginated,
  listCountries,
  type PaginatedStationsResult,
  type RandomStationFilters,
} from '@/server/repositories/stations.server'

export type FetchStationsResult =
  | {
      ok: true
      items: Station[]
      hasMore: boolean
      hasPrev: boolean
    }
  | {
      ok: false
      error: string
    }

export type StationProfileResult =
  | {
      ok: true
      station: Station
      relatedStations: Station[]
    }
  | {
      ok: false
      reason: 'not_found' | 'error'
      error: string
    }

export type RandomStationResult =
  | {
      ok: true
      station: Station
    }
  | {
      ok: false
      reason: 'not_found' | 'error'
      error: string
    }

const RELATED_STATIONS_LIMIT = 4

export async function getStationCount(): Promise<number> {
  return countStations()
}

export async function getCountries(): Promise<CountrySummary[]> {
  return listCountries()
}

export async function resolveUserCountry(countryCode: string | null): Promise<string | null> {
  if (!countryCode) return null
  try {
    return await getCountryNameByCode(countryCode)
  } catch (error) {
    console.error('[resolveUserCountry] Failed to resolve country:', error)
    return null
  }
}

export async function getStationProfile(id: string): Promise<StationProfileResult> {
  try {
    const station = await getStationById(id)
    if (!station) {
      return {
        ok: false,
        reason: 'not_found',
        error: 'Station not found',
      }
    }

    let relatedStations: Station[] = []
    try {
      relatedStations = await getRelatedStations(station, RELATED_STATIONS_LIMIT)
    } catch (error) {
      console.error('[getStationProfile] Failed to load related stations:', error)
    }

    return {
      ok: true,
      station,
      relatedStations,
    }
  } catch (error) {
    console.error('[getStationProfile] Failed to load station:', error)
    return {
      ok: false,
      reason: 'error',
      error: 'Failed to load station',
    }
  }
}

export async function listStationsForUi(
  input: ValidatedFetchStationsInput,
): Promise<FetchStationsResult> {
  try {
    const { query, country, countryCode, tag, cursorId, pageSize } = input

    // No query, no country/tag filter, no pagination cursor => random stations (discovery mode)
    if (!query && !country && !countryCode && !tag && !cursorId) {
      const items = await getRandomStations(pageSize)
      return {
        ok: true,
        items,
        hasMore: false,
        hasPrev: false,
      }
    }

    const result = await getStationsPaginated({
      query,
      country,
      ...(countryCode !== undefined ? { countryCode } : {}),
      ...(tag !== undefined ? { tag } : {}),
      cursorId,
      pageSize,
      sortBy: 'name',
      order: 'asc',
    })

    return {
      ok: true,
      items: result.items,
      hasMore: result.hasMore,
      hasPrev: result.hasPrev,
    }
  } catch (error) {
    if (error instanceof InvalidCursorError) {
      return {
        ok: false,
        error: 'Invalid cursor',
      }
    }
    console.error('[listStationsForUi] Failed to load stations:', error)
    return {
      ok: false,
      error: 'Failed to load stations',
    }
  }
}

export async function listStationsForApi(
  options: GetStationsPaginatedOptions,
): Promise<PaginatedStationsResult> {
  return getStationsPaginated(options)
}

export async function getRandomStationForApi(
  filters?: RandomStationFilters,
): Promise<Station | null> {
  return getRandomStation(filters)
}

export async function getRandomStationForUi(
  filters: RandomStationFilters = {},
): Promise<RandomStationResult> {
  try {
    let station = await getRandomStation(filters)

    if (
      !station &&
      (filters.country !== undefined ||
        filters.countryCode !== undefined ||
        filters.tag !== undefined)
    ) {
      station = await getRandomStation({ excludeId: filters.excludeId })
    }

    if (!station) {
      return {
        ok: false,
        reason: 'not_found',
        error: 'No playable station found',
      }
    }

    return {
      ok: true,
      station,
    }
  } catch (error) {
    console.error('[getRandomStationForUi] Failed to load random station:', error)
    return {
      ok: false,
      reason: 'error',
      error: 'Failed to load random station',
    }
  }
}
