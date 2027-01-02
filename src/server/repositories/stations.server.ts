import {
  and,
  asc,
  count,
  desc,
  eq,
  exists,
  gt,
  inArray,
  isNotNull,
  isNull,
  like,
  lt,
  ne,
  or,
  type SQL,
  sql,
} from 'drizzle-orm'
import { pickDailyIndex } from '@/domain/daily-discovery'
import { POPULAR_GENRES } from '@/domain/genres'
import { API_DEFAULT_PAGE_SIZE, InvalidCursorError } from '@/domain/pagination'
import type { CountrySummary, GenreCount, Order, SortField, Station } from '@/domain/station'
import { type DrizzleDb, getDb } from '@/server/db.server'
import { radioStation } from '@/server/schema.server'

export interface RandomStationFilters {
  country?: string
  countryCode?: string
  language?: string
  tag?: string
  excludeId?: string
}

export interface GetStationsPaginatedOptions {
  pageSize: number
  cursorId?: string
  beforeId?: string
  sortBy: SortField
  order: Order
  query?: string
  country?: string
  countryCode?: string
  language?: string
  tag?: string
}

export interface PaginatedStationsResult {
  items: Station[]
  hasMore: boolean
  hasPrev: boolean
}

interface CursorRow {
  id: string
  name: string
  country: string | null
}

const STATION_SELECT = {
  id: radioStation.id,
  name: radioStation.name,
  slug: radioStation.slug,
  country: radioStation.country,
  countryCode: radioStation.countryCode,
  language: radioStation.language,
  streamUrl: radioStation.streamUrl,
  homepageUrl: radioStation.homepageUrl,
  logoUrl: radioStation.logoUrl,
  tags: radioStation.tags,
} as const

interface SelectedStationRow {
  id: string
  name: string
  slug: string
  country: string | null
  countryCode: string | null
  language: string | null
  streamUrl: string | null
  homepageUrl: string | null
  logoUrl: string | null
  tags: string
}

function parseTagsJson(raw: string): string[] {
  if (!raw || raw === '[]') return []
  try {
    const parsed: unknown = JSON.parse(raw)
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string')
    }
    return []
  } catch {
    return []
  }
}

function mapRowToStation(row: SelectedStationRow): Station {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    country: row.country,
    countryCode: row.countryCode,
    language: row.language,
    streamUrl: row.streamUrl,
    homepageUrl: row.homepageUrl,
    logoUrl: row.logoUrl,
    tags: parseTagsJson(row.tags),
  }
}

export async function countStations(): Promise<number> {
  const [row] = await getDb()
    .select({ count: count() })
    .from(radioStation)
    .where(isNull(radioStation.deletedAt))
  return Number(row?.count ?? 0)
}

export async function getStationSlugsPage(options: {
  limit: number
  offset: number
}): Promise<string[]> {
  const { limit, offset } = options
  const rows = await getDb()
    .select({ slug: radioStation.slug })
    .from(radioStation)
    .where(isNull(radioStation.deletedAt))
    .orderBy(asc(radioStation.id))
    .limit(limit)
    .offset(offset)
  return rows.map((row) => row.slug)
}

export async function getStationById(id: string): Promise<Station | null> {
  const [row] = await getDb()
    .select(STATION_SELECT)
    .from(radioStation)
    .where(and(eq(radioStation.id, id), isNull(radioStation.deletedAt)))
    .limit(1)
  return row ? mapRowToStation(row) : null
}

export async function getStationBySlug(slug: string): Promise<Station | null> {
  const [row] = await getDb()
    .select(STATION_SELECT)
    .from(radioStation)
    .where(and(eq(radioStation.slug, slug), isNull(radioStation.deletedAt)))
    .limit(1)
  return row ? mapRowToStation(row) : null
}

const RELATED_TAG_SAMPLE_LIMIT = 5

function scoreRelatedCandidate(source: Station, candidate: Station): number {
  let score = 0
  if (source.tags.length > 0 && candidate.tags.length > 0) {
    const sourceTags = new Set(source.tags)
    for (const tag of candidate.tags) {
      if (sourceTags.has(tag)) score += 3
    }
  }
  if (source.country && candidate.country === source.country) score += 1
  if (source.language && candidate.language === source.language) score += 1
  return score
}

export async function getRelatedStations(station: Station, take = 4): Promise<Station[]> {
  if (take <= 0) return []

  const db = getDb()
  const sampledTags = station.tags.slice(0, RELATED_TAG_SAMPLE_LIMIT)
  const poolSize = take * 3
  const batches: Station[][] = []

  // Query each affinity separately so tag matches are not drowned out by a
  // large alphabetical country slice from a single OR + LIMIT.
  if (sampledTags.length > 0) {
    const tagList = sql.join(
      sampledTags.map((sampledTag) => sql`${sampledTag}`),
      sql`, `,
    )
    const rows = await db
      .select(STATION_SELECT)
      .from(radioStation)
      .where(
        and(
          ne(radioStation.id, station.id),
          isNull(radioStation.deletedAt),
          isNotNull(radioStation.streamUrl),
          exists(sql`(SELECT 1 FROM json_each(${radioStation.tags}) WHERE value IN (${tagList}))`),
        ),
      )
      .limit(poolSize)
    batches.push(rows.map(mapRowToStation))
  }

  if (station.country) {
    const rows = await db
      .select(STATION_SELECT)
      .from(radioStation)
      .where(
        and(
          ne(radioStation.id, station.id),
          isNull(radioStation.deletedAt),
          isNotNull(radioStation.streamUrl),
          eq(radioStation.country, station.country),
        ),
      )
      .limit(poolSize)
    batches.push(rows.map(mapRowToStation))
  }

  if (batches.length === 0 && station.language) {
    const rows = await db
      .select(STATION_SELECT)
      .from(radioStation)
      .where(
        and(
          ne(radioStation.id, station.id),
          isNull(radioStation.deletedAt),
          isNotNull(radioStation.streamUrl),
          eq(radioStation.language, station.language),
        ),
      )
      .limit(poolSize)
    batches.push(rows.map(mapRowToStation))
  }

  if (batches.length === 0) return []

  const byId = new Map<string, Station>()
  for (const batch of batches) {
    for (const candidate of batch) {
      byId.set(candidate.id, candidate)
    }
  }

  return [...byId.values()]
    .map((candidate) => ({
      candidate,
      score: scoreRelatedCandidate(station, candidate),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score
      const byName = a.candidate.name.localeCompare(b.candidate.name)
      if (byName !== 0) return byName
      return a.candidate.id.localeCompare(b.candidate.id)
    })
    .slice(0, take)
    .map((entry) => entry.candidate)
}

export async function getCountryGenreBreakdown(
  country: string,
  tags: readonly string[],
  limit = 6,
): Promise<GenreCount[]> {
  if (tags.length === 0) return []

  const tagList = sql.join(
    tags.map((tag) => sql`${tag}`),
    sql`, `,
  )
  // DISTINCT guards against a station repeating a tag inside its JSON array.
  const rows = getDb().all(sql`
    SELECT je.value AS tag, COUNT(DISTINCT rs.id) AS station_count
    FROM ${radioStation} AS rs, json_each(rs.tags) AS je
    WHERE rs.country = ${country} AND rs.deleted_at IS NULL AND je.value IN (${tagList})
    GROUP BY je.value
    ORDER BY station_count DESC, je.value ASC
    LIMIT ${limit}
  `) as Array<{ tag: string; station_count: number }>

  return rows.map((row) => ({ tag: row.tag, stationCount: Number(row.station_count) }))
}

export async function getCountryNameByCode(countryCode: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ country: radioStation.country })
    .from(radioStation)
    .where(
      and(
        eq(radioStation.countryCode, countryCode),
        isNotNull(radioStation.country),
        isNull(radioStation.deletedAt),
      ),
    )
    .limit(1)
  return row?.country ?? null
}

const countriesCache = new WeakMap<DrizzleDb, readonly CountrySummary[]>()

export async function listCountries(): Promise<CountrySummary[]> {
  const db = getDb()
  const cached = countriesCache.get(db)
  if (cached) {
    return [...cached]
  }

  const stationCount = count()
  const rows = await db
    .select({
      country: radioStation.country,
      code: sql<string | null>`MAX(${radioStation.countryCode})`,
      stationCount,
    })
    .from(radioStation)
    .where(and(isNotNull(radioStation.country), isNull(radioStation.deletedAt)))
    .groupBy(radioStation.country)
    .orderBy(desc(stationCount), asc(radioStation.country))

  const summaries: CountrySummary[] = rows
    .filter((row): row is typeof row & { country: string } => row.country !== null)
    .map((row) => ({
      name: row.country,
      code: row.code ? row.code.toUpperCase() : null,
      stationCount: Number(row.stationCount),
    }))

  countriesCache.set(db, summaries)
  return [...summaries]
}

function buildSearchClause(queryLower: string): SQL {
  const clause = or(
    sql`instr(unicode_lower(${radioStation.name}), ${queryLower}) > 0`,
    sql`instr(unicode_lower(${radioStation.country}), ${queryLower}) > 0`,
    sql`instr(unicode_lower(${radioStation.language}), ${queryLower}) > 0`,
    exists(
      sql`(SELECT 1 FROM json_each(${radioStation.tags}) WHERE instr(unicode_lower(value), ${queryLower}) > 0)`,
    ),
  )
  if (clause === undefined) {
    throw new Error('Search clause is empty')
  }
  return clause
}

function buildCountryLanguageTagClauses(filters: {
  country?: string
  countryCode?: string
  language?: string
  tag?: string
}): SQL[] {
  const { country, countryCode, language, tag } = filters
  const clauses: SQL[] = []

  if (country !== undefined) {
    clauses.push(eq(radioStation.country, country))
  }

  if (countryCode !== undefined) {
    clauses.push(eq(radioStation.countryCode, countryCode))
  }

  if (language !== undefined) {
    clauses.push(eq(radioStation.language, language))
  }

  if (tag !== undefined) {
    clauses.push(exists(sql`(SELECT 1 FROM json_each(${radioStation.tags}) WHERE value = ${tag})`))
  }

  return clauses
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = items[i]
    items[i] = items[j]
    items[j] = tmp
  }
  return items
}

const RANDOM_ROWID_FAST_PATH_MIN_SPAN = 2000

export async function getRandomStations(take = API_DEFAULT_PAGE_SIZE): Promise<Station[]> {
  if (take <= 0) return []

  const db = getDb()
  const [bounds] = await db
    .select({
      minId: sql<number | null>`MIN(rowid)`,
      maxId: sql<number | null>`MAX(rowid)`,
    })
    .from(radioStation)
    .where(isNull(radioStation.deletedAt))

  if (!bounds || bounds.minId === null || bounds.maxId === null) {
    return []
  }

  const minId = Number(bounds.minId)
  const maxId = Number(bounds.maxId)
  const span = maxId - minId + 1

  // Fast path for large catalogs: probe random primary-key rowids in O(take) without scanning the table
  if (span > RANDOM_ROWID_FAST_PATH_MIN_SPAN) {
    const sampleSize = Math.min(take * 3, span)
    const candidateIds = new Set<number>()
    while (candidateIds.size < sampleSize) {
      candidateIds.add(minId + Math.floor(Math.random() * span))
    }

    const rowids = [...candidateIds]
    const sampled = await db
      .select(STATION_SELECT)
      .from(radioStation)
      .where(
        and(
          inArray(sql<number>`rowid`, rowids),
          isNull(radioStation.deletedAt),
          isNotNull(radioStation.streamUrl),
        ),
      )

    if (sampled.length >= take) {
      return shuffleInPlace(sampled.map(mapRowToStation)).slice(0, take)
    }
  }

  // Fallback for small or sparse catalogs (e.g., unit tests)
  const fallbackRows = await db
    .select(STATION_SELECT)
    .from(radioStation)
    .where(and(isNull(radioStation.deletedAt), isNotNull(radioStation.streamUrl)))
    .orderBy(sql`RANDOM()`)
    .limit(take)

  return fallbackRows.map(mapRowToStation)
}

export async function getRandomStation(
  filters: RandomStationFilters = {},
): Promise<Station | null> {
  const { country, countryCode, language, tag, excludeId } = filters

  if (
    country === undefined &&
    countryCode === undefined &&
    language === undefined &&
    tag === undefined
  ) {
    const candidates = await getRandomStations(excludeId ? 2 : 1)
    return candidates.find((station) => station.id !== excludeId) ?? candidates[0] ?? null
  }

  const whereClauses: SQL[] = [
    isNull(radioStation.deletedAt),
    isNotNull(radioStation.streamUrl),
    ...buildCountryLanguageTagClauses({ country, countryCode, language, tag }),
  ]

  const rows = await getDb()
    .select(STATION_SELECT)
    .from(radioStation)
    .where(and(...whereClauses))
    .orderBy(sql`RANDOM()`)
    .limit(excludeId ? 2 : 1)

  const picked = excludeId ? (rows.find((row) => row.id !== excludeId) ?? null) : (rows[0] ?? null)
  return picked ? mapRowToStation(picked) : null
}

/**
 * Up to `limit` stations in `id` order, starting at the day's index and wrapping around, so
 * candidate 0 is the day's pick and the rest are deterministic fallbacks.
 */
async function pickCandidatesForDay(
  dayNumber: number,
  where: SQL | undefined,
  limit: number,
): Promise<Station[]> {
  const db = getDb()
  const [total] = await db.select({ count: count() }).from(radioStation).where(where)
  const candidateCount = Number(total?.count ?? 0)
  if (candidateCount === 0 || limit < 1) return []

  const start = pickDailyIndex(dayNumber, candidateCount)
  const selectPage = (offset: number, size: number) =>
    db
      .select(STATION_SELECT)
      .from(radioStation)
      .where(where)
      .orderBy(asc(radioStation.id))
      .limit(size)
      .offset(offset)

  const wanted = Math.min(limit, candidateCount)
  const rows = await selectPage(start, wanted)
  if (rows.length < wanted) rows.push(...(await selectPage(0, wanted - rows.length)))
  return rows.map(mapRowToStation)
}

export async function getDailyStationCandidates(
  dayNumber: number,
  limit: number,
): Promise<Station[]> {
  const playable = and(isNull(radioStation.deletedAt), isNotNull(radioStation.streamUrl))
  const genreList = sql.join(
    POPULAR_GENRES.map((genre) => sql`${genre.tag}`),
    sql`, `,
  )
  // Prefer stations that can fill the whole banner and load over HTTPS.
  const complete = and(
    playable,
    like(radioStation.streamUrl, 'https://%'),
    like(radioStation.logoUrl, 'https://%'),
    isNotNull(radioStation.country),
    ne(radioStation.country, ''),
    // Tags are free-form (networks, cities...), so require a recognizable genre.
    exists(sql`(SELECT 1 FROM json_each(${radioStation.tags}) WHERE value IN (${genreList}))`),
  )
  const completeCandidates = await pickCandidatesForDay(dayNumber, complete, limit)
  return completeCandidates.length > 0
    ? completeCandidates
    : pickCandidatesForDay(dayNumber, playable, limit)
}

function buildKeysetCondition(
  sortBy: SortField,
  order: Order,
  isBackwards: boolean,
  cursor: CursorRow,
): SQL | undefined {
  const idCmp = isBackwards ? lt(radioStation.id, cursor.id) : gt(radioStation.id, cursor.id)

  if (sortBy === 'name') {
    const activeAsc = isBackwards ? order === 'desc' : order === 'asc'
    const nameCmp = activeAsc
      ? gt(radioStation.name, cursor.name)
      : lt(radioStation.name, cursor.name)
    return or(nameCmp, and(eq(radioStation.name, cursor.name), idCmp))
  }

  // sortBy === 'country'
  // Preserve PostgreSQL NULL ordering parity:
  //   Forward ASC  : (country IS NULL) ASC,  country ASC,  id ASC  (NULLS LAST)
  //   Backward ASC : (country IS NULL) DESC, country DESC, id DESC
  //   Forward DESC : (country IS NULL) DESC, country DESC, id ASC  (NULLS FIRST)
  //   Backward DESC: (country IS NULL) ASC,  country ASC,  id DESC
  const nullsLast = isBackwards ? order === 'desc' : order === 'asc'

  if (nullsLast) {
    if (cursor.country === null) {
      return and(isNull(radioStation.country), idCmp)
    }
    return or(
      isNull(radioStation.country),
      gt(radioStation.country, cursor.country),
      and(eq(radioStation.country, cursor.country), idCmp),
    )
  }

  // nullsFirst (country DESC)
  if (cursor.country === null) {
    return or(isNotNull(radioStation.country), idCmp)
  }
  return and(
    isNotNull(radioStation.country),
    or(
      lt(radioStation.country, cursor.country),
      and(eq(radioStation.country, cursor.country), idCmp),
    ),
  )
}

function buildOrderByClauses(sortBy: SortField, order: Order, isBackwards: boolean): SQL[] {
  const activeAsc = isBackwards ? order === 'desc' : order === 'asc'
  const idOrder = isBackwards ? desc(radioStation.id) : asc(radioStation.id)

  if (sortBy === 'country') {
    const countryNullFlag = sql`(${radioStation.country} IS NULL)`
    return [
      activeAsc ? asc(countryNullFlag) : desc(countryNullFlag),
      activeAsc ? asc(radioStation.country) : desc(radioStation.country),
      idOrder,
    ]
  }

  return [activeAsc ? asc(radioStation.name) : desc(radioStation.name), idOrder]
}

export async function getStationsPaginated(
  options: GetStationsPaginatedOptions,
): Promise<PaginatedStationsResult> {
  const {
    pageSize,
    cursorId,
    beforeId,
    sortBy,
    order,
    query,
    country,
    countryCode,
    language,
    tag,
  } = options
  const db = getDb()

  const isBackwards = beforeId !== undefined
  const activeCursorId = isBackwards ? beforeId : cursorId

  let cursorRow: CursorRow | undefined
  if (activeCursorId !== undefined) {
    const [found] = await db
      .select({
        id: radioStation.id,
        name: radioStation.name,
        country: radioStation.country,
      })
      .from(radioStation)
      .where(and(eq(radioStation.id, activeCursorId), isNull(radioStation.deletedAt)))
      .limit(1)
    if (!found) {
      throw new InvalidCursorError()
    }
    cursorRow = found
  }

  const whereClauses: SQL[] = [isNull(radioStation.deletedAt)]

  if (query !== undefined && query !== '') {
    whereClauses.push(buildSearchClause(query.toLowerCase()))
  }

  whereClauses.push(...buildCountryLanguageTagClauses({ country, countryCode, language, tag }))

  if (cursorRow !== undefined) {
    const keyset = buildKeysetCondition(sortBy, order, isBackwards, cursorRow)
    if (keyset) {
      whereClauses.push(keyset)
    }
  }

  const rows = await db
    .select(STATION_SELECT)
    .from(radioStation)
    .where(and(...whereClauses))
    .orderBy(...buildOrderByClauses(sortBy, order, isBackwards))
    .limit(pageSize + 1)

  const items = rows.map(mapRowToStation)
  const hasExtra = items.length > pageSize
  const pageItems = isBackwards ? items.slice(0, pageSize).reverse() : items.slice(0, pageSize)

  const hasMore = isBackwards ? pageItems.length > 0 : hasExtra
  const hasPrev = isBackwards ? hasExtra : cursorId !== undefined && pageItems.length > 0

  return {
    items: pageItems,
    hasMore,
    hasPrev,
  }
}
