import {
  countStations,
  getNextStation,
  getPreviousStation,
  getRandomStations,
  getStationsPaginated,
  listDistinctCountries,
  type GetStationsPaginatedOptions,
  type PaginatedStationsResult,
} from '@/server/repositories/stations.repo'
import { InvalidCursorError } from '@/domain/pagination'
import type { Station, ValidatedFetchStationsInput } from '@/domain/station'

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

export async function getStationCount(): Promise<number> {
  return countStations()
}

export async function getCountries(): Promise<string[]> {
  return listDistinctCountries()
}

export async function getNextPlayableStation(id: string): Promise<Station | null> {
  return getNextStation(id)
}

export async function getPreviousPlayableStation(id: string): Promise<Station | null> {
  return getPreviousStation(id)
}

export async function listStationsForUi(
  input: ValidatedFetchStationsInput,
): Promise<FetchStationsResult> {
  try {
    const { query, country, cursorId, pageSize } = input

    // No query, no country filter, no pagination cursor => random stations (discovery mode)
    if (!query && !country && !cursorId) {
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
