import { type DailyDiscovery, getNextUtcMidnight, getUtcDayNumber } from '@/domain/daily-discovery'
import { POPULAR_GENRES } from '@/domain/genres'
import { calculateCountryDistanceKm } from '@/domain/geo'
import { InvalidCursorError, UI_PAGE_SIZE } from '@/domain/pagination'
import {
  type CountrySummary,
  type GenreCount,
  MIN_INDEXABLE_COUNTRY_STATIONS,
  type Station,
  type ValidatedFetchStationsInput,
} from '@/domain/station'
import {
  getCountryGenreBreakdown,
  getCountryNameByCode,
  getDailyStationCandidates,
  getRandomStation,
  getRandomStations,
  getRelatedStations,
  getStationById,
  getStationBySlug,
  getStationsPaginated,
  listCountries,
  type RandomStationFilters,
} from '@/server/repositories/stations.server'
import { probeLogoUrl, probeStreamUrl } from '@/server/url-probe.server'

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

export type CountryPageResult =
  | {
      ok: true
      country: CountrySummary
      stations: Station[]
      hasMore: boolean
      lastStationId: string | null
      topGenres: GenreCount[]
      nearbyCountries: CountrySummary[]
    }
  | {
      ok: false
      reason: 'not_found' | 'error'
      error: string
    }

const RELATED_STATIONS_LIMIT = 4
const NEARBY_COUNTRIES_LIMIT = 8

function findNearbyCountries(code: string, countries: CountrySummary[]): CountrySummary[] {
  return countries
    .filter((entry) => entry.stationCount >= MIN_INDEXABLE_COUNTRY_STATIONS)
    .flatMap((entry) => {
      const km = calculateCountryDistanceKm(code, entry.code)
      return km === null ? [] : [{ entry, km }]
    })
    .sort((a, b) => a.km - b.km)
    .slice(0, NEARBY_COUNTRIES_LIMIT)
    .map(({ entry }) => entry)
}

const DAILY_CANDIDATE_LIMIT = 6
const UNVERIFIED_DAILY_RETRY_MS = 10 * 60_000

type DailyPick = { station: Station | null; verified: boolean }

type DailyPickCacheEntry = {
  dayNumber: number
  createdAt: number
  pick: Promise<DailyPick>
  /** Unset while the probes are still running. */
  verified?: boolean
}

let dailyPickCache: DailyPickCacheEntry | null = null

async function isDailyCandidatePlayable(station: Station): Promise<boolean> {
  const [logoOk, streamOk] = await Promise.all([
    probeLogoUrl(station.logoUrl),
    probeStreamUrl(station.streamUrl),
  ])
  return logoOk && streamOk
}

/** The first candidate, in order, whose logo and stream both answer; candidate 0 if none do. */
async function pickVerifiedDailyStation(dayNumber: number): Promise<DailyPick> {
  const candidates = await getDailyStationCandidates(dayNumber, DAILY_CANDIDATE_LIMIT)
  const playable = await Promise.all(candidates.map(isDailyCandidatePlayable))
  const index = playable.indexOf(true)
  return index >= 0
    ? { station: candidates[index], verified: true }
    : { station: candidates[0] ?? null, verified: false }
}

/** Shares one probe run per day across concurrent requests; unverified picks are retried later. */
function getDailyPick(dayNumber: number): Promise<DailyPick> {
  const cached = dailyPickCache
  if (
    cached?.dayNumber === dayNumber &&
    (cached.verified !== false || Date.now() - cached.createdAt < UNVERIFIED_DAILY_RETRY_MS)
  ) {
    return cached.pick
  }

  const entry: DailyPickCacheEntry = {
    dayNumber,
    createdAt: Date.now(),
    pick: pickVerifiedDailyStation(dayNumber),
  }
  dailyPickCache = entry
  entry.pick.then(
    (pick) => {
      entry.verified = pick.verified
    },
    () => {
      if (dailyPickCache === entry) dailyPickCache = null
    },
  )
  return entry.pick
}

export function resetDailyDiscoveryCacheForTesting(): void {
  dailyPickCache = null
}

export async function getDailyDiscovery(now: Date = new Date()): Promise<DailyDiscovery | null> {
  try {
    const { station } = await getDailyPick(getUtcDayNumber(now))
    return station ? { station, expiresAt: getNextUtcMidnight(now).toISOString() } : null
  } catch (error) {
    console.error('[getDailyDiscovery] Failed to load daily station:', error)
    return null
  }
}

export async function getCountryPage(code: string): Promise<CountryPageResult> {
  try {
    const countries = await listCountries()
    const country = countries.find((entry) => entry.code === code)
    if (!country) {
      return { ok: false, reason: 'not_found', error: 'Country not found' }
    }

    const [paginated, topGenres] = await Promise.all([
      getStationsPaginated({
        country: country.name,
        pageSize: UI_PAGE_SIZE,
        sortBy: 'name',
        order: 'asc',
      }),
      getCountryGenreBreakdown(
        country.name,
        POPULAR_GENRES.map((genre) => genre.tag),
      ).catch((error) => {
        console.error('[getCountryPage] Failed to load genre breakdown:', error)
        return [] as GenreCount[]
      }),
    ])

    return {
      ok: true,
      country,
      stations: paginated.items,
      hasMore: paginated.hasMore,
      lastStationId: paginated.items.at(-1)?.id ?? null,
      topGenres,
      nearbyCountries: findNearbyCountries(code, countries),
    }
  } catch (error) {
    console.error('[getCountryPage] Failed to load country:', error)
    return { ok: false, reason: 'error', error: 'Failed to load country' }
  }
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

/**
 * Loads a station profile by slug, falling back to the legacy id so old
 * `/stations/<id>` links keep working (the route redirects them to the slug).
 */
export async function getStationProfile(key: string): Promise<StationProfileResult> {
  try {
    const station = (await getStationBySlug(key)) ?? (await getStationById(key))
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
        // Every request draws a fresh random sample, so a full page means there is more to show.
        hasMore: items.length >= pageSize,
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
