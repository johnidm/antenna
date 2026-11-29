import { MAX_FILTER_LENGTH, MAX_QUERY_LENGTH, normalizeOptionalText } from '@/domain/station'

export type StationsSearch = {
  q?: string
  country?: string
}

export function parseStationsSearch(search: Record<string, unknown>): StationsSearch {
  const q =
    typeof search.q === 'string'
      ? normalizeOptionalText(search.q, MAX_QUERY_LENGTH)
      : undefined
  const country =
    typeof search.country === 'string'
      ? normalizeOptionalText(search.country, MAX_FILTER_LENGTH)
      : undefined

  return {
    ...(q !== undefined ? { q } : {}),
    ...(country !== undefined ? { country } : {}),
  }
}
