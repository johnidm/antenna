import { MAX_FILTER_LENGTH, MAX_QUERY_LENGTH, normalizeOptionalText } from '@/domain/station'

export type StationsSearch = {
  q?: string
  country?: string
  tag?: string
  favorites?: true
  recent?: true
}

function parseFavoritesFlag(value: unknown): true | undefined {
  if (value === true || value === 'true' || value === '1') return true
  return undefined
}

function parseRecentFlag(value: unknown): true | undefined {
  if (value === true || value === 'true' || value === '1') return true
  return undefined
}

export function parseStationsSearch(search: Record<string, unknown>): StationsSearch {
  const q =
    typeof search.q === 'string' ? normalizeOptionalText(search.q, MAX_QUERY_LENGTH) : undefined
  const favorites = q === undefined ? parseFavoritesFlag(search.favorites) : undefined
  const recent =
    q === undefined && favorites === undefined ? parseRecentFlag(search.recent) : undefined
  const country =
    q === undefined &&
    favorites === undefined &&
    recent === undefined &&
    typeof search.country === 'string'
      ? normalizeOptionalText(search.country, MAX_FILTER_LENGTH)
      : undefined
  const tag =
    q === undefined &&
    favorites === undefined &&
    recent === undefined &&
    typeof search.tag === 'string'
      ? normalizeOptionalText(search.tag, MAX_FILTER_LENGTH)
      : undefined

  return {
    ...(q !== undefined ? { q } : {}),
    ...(favorites !== undefined ? { favorites } : {}),
    ...(recent !== undefined ? { recent } : {}),
    ...(country !== undefined ? { country } : {}),
    ...(tag !== undefined ? { tag } : {}),
  }
}

/** What Home is showing: exactly one of these. */
export type BrowseView =
  | { kind: 'recommendations' }
  | { kind: 'search'; query: string }
  | { kind: 'filtered'; country?: string; tag?: string }
  | { kind: 'favorites' }
  | { kind: 'recent' }

export function toBrowseView(search: Record<string, unknown>): BrowseView {
  const { q, favorites, recent, country, tag } = parseStationsSearch(search)
  if (q !== undefined) return { kind: 'search', query: q }
  if (favorites) return { kind: 'favorites' }
  if (recent) return { kind: 'recent' }
  if (country === undefined && tag === undefined) return { kind: 'recommendations' }
  return {
    kind: 'filtered',
    ...(country !== undefined ? { country } : {}),
    ...(tag !== undefined ? { tag } : {}),
  }
}

/** The URL search for a country, a genre, both or neither. */
export function filterSearch(country: string | null, tag: string | null): StationsSearch {
  return { ...(country ? { country } : {}), ...(tag ? { tag } : {}) }
}

/** Favorites and Recently Played open on one click and close on the next. */
export function toggleViewSearch(
  view: BrowseView | null,
  target: 'favorites' | 'recent',
): StationsSearch {
  return view?.kind === target ? {} : { [target]: true }
}

export function toggleCountrySearch(view: BrowseView | null, country: string): StationsSearch {
  return view?.kind === 'filtered' && view.country === country ? {} : { country }
}

/** Where the search box leads: typed text replaces every view; emptying it only ends a search. */
export function searchAfterTyping(view: BrowseView, text: string): StationsSearch {
  if (text) return { q: text }
  if (view.kind === 'filtered') return filterSearch(view.country ?? null, view.tag ?? null)
  if (view.kind === 'favorites') return { favorites: true }
  if (view.kind === 'recent') return { recent: true }
  return {}
}
