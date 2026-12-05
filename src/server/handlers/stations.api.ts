import {
  API_DEFAULT_PAGE_SIZE,
  buildNextPageUrl,
  buildPrevPageUrl,
  clampPageSize,
  decodeCursor,
  encodeCursor,
  InvalidCursorError,
  MAX_PAGE_SIZE,
  type PaginatedResponse,
} from '@/domain/pagination'
import {
  MAX_FILTER_LENGTH,
  MAX_QUERY_LENGTH,
  normalizeOptionalText,
  parseOrder,
  parseSortField,
  type Station,
} from '@/domain/station'
import { getRandomStationForApi, listStationsForApi } from '@/server/services/stations.service'

const PUBLIC_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
} as const

const SUCCESS_HEADERS = {
  ...PUBLIC_CORS_HEADERS,
  'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
} as const

const NO_STORE_HEADERS = {
  ...PUBLIC_CORS_HEADERS,
  'Cache-Control': 'no-store',
} as const

export async function handleGetStationsRequest(url: URL): Promise<Response> {
  const sp = url.searchParams

  const cursorParam = sp.get('cursor') ?? undefined
  const beforeParam = sp.get('before') ?? undefined

  const pageSize = clampPageSize(sp.get('pageSize'), API_DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE)
  const sortBy = parseSortField(sp.get('sortBy'))
  const order = parseOrder(sp.get('order'))

  const query = normalizeOptionalText(sp.get('q'), MAX_QUERY_LENGTH)
  const country = normalizeOptionalText(sp.get('country'), MAX_FILTER_LENGTH)
  const language = normalizeOptionalText(sp.get('language'), MAX_FILTER_LENGTH)
  const tag = normalizeOptionalText(sp.get('tag'), MAX_FILTER_LENGTH)

  let cursorId: string | undefined
  if (cursorParam) {
    try {
      cursorId = decodeCursor(cursorParam)
    } catch {
      return Response.json(
        { error: 'Invalid cursor' },
        { status: 400, headers: PUBLIC_CORS_HEADERS },
      )
    }
  }

  let beforeId: string | undefined
  if (beforeParam) {
    try {
      beforeId = decodeCursor(beforeParam)
    } catch {
      return Response.json(
        { error: 'Invalid before cursor' },
        { status: 400, headers: PUBLIC_CORS_HEADERS },
      )
    }
  }

  let page: Station[]
  let hasMore: boolean
  let hasPrev: boolean
  try {
    const result = await listStationsForApi({
      pageSize,
      cursorId,
      beforeId,
      sortBy,
      order,
      query,
      country,
      language,
      tag,
    })
    page = result.items
    hasMore = result.hasMore
    hasPrev = result.hasPrev
  } catch (error) {
    if (error instanceof InvalidCursorError) {
      return Response.json(
        { error: 'Invalid cursor' },
        { status: 400, headers: PUBLIC_CORS_HEADERS },
      )
    }
    console.error('[GET /api/radio/stations] Failed to load stations:', error)
    return Response.json(
      { error: 'Internal server error' },
      { status: 500, headers: PUBLIC_CORS_HEADERS },
    )
  }

  const lastItem = page[page.length - 1]
  const firstItem = page[0]

  const nextCursor = hasMore && lastItem ? encodeCursor(lastItem.id) : null
  const prevCursor = hasPrev && firstItem ? encodeCursor(firstItem.id) : null

  const response: PaginatedResponse<Station> = {
    data: page,
    pagination: {
      nextCursor,
      nextPage: buildNextPageUrl(url, nextCursor),
      prevPage: buildPrevPageUrl(url, prevCursor),
      hasMore,
      pageSize,
    },
  }

  return Response.json(response, { headers: SUCCESS_HEADERS })
}

export async function handleGetRandomStationRequest(url: URL): Promise<Response> {
  const sp = url.searchParams

  const country = normalizeOptionalText(sp.get('country'), MAX_FILTER_LENGTH)
  const language = normalizeOptionalText(sp.get('language'), MAX_FILTER_LENGTH)
  const tag = normalizeOptionalText(sp.get('tag'), MAX_FILTER_LENGTH)

  let station: Station | null
  try {
    station = await getRandomStationForApi({ country, language, tag })
  } catch (error) {
    console.error('[GET /api/radio/random] Failed to load random station:', error)
    return Response.json(
      { error: 'Internal server error' },
      { status: 500, headers: PUBLIC_CORS_HEADERS },
    )
  }

  if (!station) {
    return Response.json(
      { error: 'No matching station found' },
      { status: 404, headers: NO_STORE_HEADERS },
    )
  }

  return Response.json({ data: station }, { headers: NO_STORE_HEADERS })
}
