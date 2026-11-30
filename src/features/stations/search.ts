import { MAX_FILTER_LENGTH, MAX_QUERY_LENGTH, normalizeOptionalText } from '@/domain/station'

export type StationsSearch = {
  q?: string
  country?: string
  favorites?: true
}

function parseFavoritesFlag(value: unknown): true | undefined {
  if (value === true || value === 'true' || value === '1') return true
  return undefined
}

export function parseStationsSearch(search: Record<string, unknown>): StationsSearch {
  const q =
    typeof search.q === 'string' ? normalizeOptionalText(search.q, MAX_QUERY_LENGTH) : undefined
  const favorites = parseFavoritesFlag(search.favorites)
  const country =
    favorites === undefined && typeof search.country === 'string'
      ? normalizeOptionalText(search.country, MAX_FILTER_LENGTH)
      : undefined

  return {
    ...(q !== undefined ? { q } : {}),
    ...(favorites !== undefined ? { favorites } : {}),
    ...(country !== undefined ? { country } : {}),
  }
}
