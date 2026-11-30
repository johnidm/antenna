import { API_DEFAULT_PAGE_SIZE, InvalidCursorError } from '@/domain/pagination'
import type { Order, SortField, Station } from '@/domain/station'
import { getDb } from '@/server/db'

export interface GetStationsPaginatedOptions {
  pageSize: number
  cursorId?: string
  beforeId?: string
  sortBy: SortField
  order: Order
  query?: string
  country?: string
  language?: string
  tag?: string
}

export interface PaginatedStationsResult {
  items: Station[]
  hasMore: boolean
  hasPrev: boolean
}

function isRecordNotFoundError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2025'
  )
}

export async function countStations(): Promise<number> {
  return getDb().radioStation.count()
}

export async function getStationById(id: string): Promise<Station | null> {
  return getDb().radioStation.findUnique({
    where: { id },
  })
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

  const sampledTags = station.tags.slice(0, RELATED_TAG_SAMPLE_LIMIT)
  const poolSize = take * 3
  const baseWhere = {
    id: { not: station.id },
    streamUrl: { not: null },
  } as const

  // Query each affinity separately so tag matches are not drowned out by a
  // large alphabetical country slice from a single OR + take.
  const queries: Array<Promise<Station[]>> = []

  if (sampledTags.length > 0) {
    queries.push(
      getDb().radioStation.findMany({
        where: { ...baseWhere, tags: { hasSome: sampledTags } },
        take: poolSize,
      }),
    )
  }
  if (station.country) {
    queries.push(
      getDb().radioStation.findMany({
        where: { ...baseWhere, country: station.country },
        take: poolSize,
      }),
    )
  }
  if (queries.length === 0 && station.language) {
    queries.push(
      getDb().radioStation.findMany({
        where: { ...baseWhere, language: station.language },
        take: poolSize,
      }),
    )
  }

  if (queries.length === 0) return []

  const batches = await Promise.all(queries)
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

export async function listDistinctCountries(): Promise<string[]> {
  const rows = await getDb().radioStation.findMany({
    where: { country: { not: null } },
    select: { country: true },
    distinct: ['country'],
    orderBy: { country: 'asc' },
  })
  return rows.map((row) => row.country as string)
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

export async function getRandomStations(take = API_DEFAULT_PAGE_SIZE): Promise<Station[]> {
  if (take <= 0) return []

  const db = getDb()

  // Fast path for large tables: page-level TABLESAMPLE avoids full-table COUNT(*) and large OFFSET scans
  const sampled = await db.$queryRaw<Station[]>`
    SELECT
      id,
      name,
      country,
      country_code AS "countryCode",
      language,
      stream_url AS "streamUrl",
      homepage_url AS "homepageUrl",
      logo_url AS "logoUrl",
      tags
    FROM "radio_station" TABLESAMPLE SYSTEM (5)
    WHERE "stream_url" IS NOT NULL
    ORDER BY random()
    LIMIT ${take}
  `

  if (sampled.length >= take) {
    return sampled
  }

  // Fallback for small/sparse tables (e.g., local fixtures, test DBs)
  const playableWhere = { streamUrl: { not: null } } as const
  const count = await db.radioStation.count({ where: playableWhere })
  if (count === 0) return []

  const maxSkip = Math.max(0, count - take)
  const randomSkip = maxSkip === 0 ? 0 : Math.floor(Math.random() * (maxSkip + 1))

  const fallbackItems = await db.radioStation.findMany({
    where: playableWhere,
    skip: randomSkip,
    take,
  })

  return shuffleInPlace(fallbackItems)
}

export async function getStationsPaginated(
  options: GetStationsPaginatedOptions,
): Promise<PaginatedStationsResult> {
  const { pageSize, cursorId, beforeId, sortBy, order, query, country, language, tag } = options

  const isBackwards = beforeId !== undefined

  const activeOrder = isBackwards ? (order === 'asc' ? 'desc' : 'asc') : order
  const idOrder: 'asc' | 'desc' = isBackwards ? 'desc' : 'asc'

  const orderBy =
    sortBy === 'country'
      ? [{ country: activeOrder }, { id: idOrder }]
      : [{ name: activeOrder }, { id: idOrder }]

  const activeCursorId = isBackwards ? beforeId : cursorId

  let items: Station[]
  try {
    items = await getDb().radioStation.findMany({
      where: {
        ...(query !== undefined &&
          query !== '' && {
            name: { contains: query, mode: 'insensitive' },
          }),
        ...(country !== undefined && { country }),
        ...(language !== undefined && { language }),
        ...(tag !== undefined && { tags: { has: tag } }),
      },
      orderBy,
      ...(activeCursorId !== undefined && { cursor: { id: activeCursorId }, skip: 1 }),
      take: pageSize + 1,
    })
  } catch (error) {
    if (activeCursorId !== undefined && isRecordNotFoundError(error)) {
      throw new InvalidCursorError()
    }
    throw error
  }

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
