import { type GlobeRegionId, isGlobeRegionId } from '@/domain/geo'
import { MAX_FILTER_LENGTH, normalizeOptionalText } from '@/domain/station'

export type GlobeSearch = {
  country?: string
  region?: Exclude<GlobeRegionId, 'all'>
}

export function parseGlobeSearch(search: Record<string, unknown>): GlobeSearch {
  const country =
    typeof search.country === 'string'
      ? normalizeOptionalText(search.country, MAX_FILTER_LENGTH)
      : undefined
  const rawRegion =
    typeof search.region === 'string' ? search.region.trim().toLowerCase() : undefined
  const region = isGlobeRegionId(rawRegion) ? rawRegion : undefined

  return {
    ...(country !== undefined ? { country } : {}),
    ...(region !== undefined ? { region } : {}),
  }
}
