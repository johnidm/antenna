import { createFileRoute } from '@tanstack/react-router'
import { getRequestUrl } from '@tanstack/react-start/server'
import { InvalidCursorError, getStationsPaginated } from '@/lib/repositories/stations'
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  encodeCursor,
  decodeCursor,
  buildNextPageUrl,
  buildPrevPageUrl,
  type PaginatedResponse,
} from '@/lib/pagination'
import { clampPageSize } from '@/lib/validation'
import type { RadioStationModel as RadioStation } from '../../../../generated/prisma/models/RadioStation.js'

const SORT_FIELDS = ['name', 'country'] as const
const ORDER_VALUES = ['asc', 'desc'] as const

type SortField = (typeof SORT_FIELDS)[number]
type Order = (typeof ORDER_VALUES)[number]

export const Route = createFileRoute('/api/radio/stations')({
  server: {
    handlers: {
      GET: async () => {
        const url = getRequestUrl()
        const sp = url.searchParams

        const cursorParam = sp.get('cursor') ?? undefined
        const beforeParam = sp.get('before') ?? undefined

        const pageSize = clampPageSize(sp.get('pageSize'), DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE)

        const sortByParam = sp.get('sortBy') ?? 'name'
        const sortBy: SortField = (SORT_FIELDS as readonly string[]).includes(sortByParam)
          ? (sortByParam as SortField)
          : 'name'

        const orderParam = sp.get('order') ?? 'asc'
        const order: Order = (ORDER_VALUES as readonly string[]).includes(orderParam)
          ? (orderParam as Order)
          : 'asc'

        const country = sp.get('country') ?? undefined
        const language = sp.get('language') ?? undefined
        const tag = sp.get('tag') ?? undefined

        let cursorId: string | undefined
        if (cursorParam) {
          try {
            cursorId = decodeCursor(cursorParam)
          } catch {
            return Response.json({ error: 'Invalid cursor' }, { status: 400 })
          }
        }

        let beforeId: string | undefined
        if (beforeParam) {
          try {
            beforeId = decodeCursor(beforeParam)
          } catch {
            return Response.json({ error: 'Invalid before cursor' }, { status: 400 })
          }
        }

        let page: RadioStation[]
        let hasMore: boolean
        let hasPrev: boolean
        try {
          const result = await getStationsPaginated({
            pageSize,
            cursorId,
            beforeId,
            sortBy,
            order,
            country,
            language,
            tag,
          })
          page = result.items
          hasMore = result.hasMore
          hasPrev = result.hasPrev
        } catch (error) {
          if (error instanceof InvalidCursorError) {
            return Response.json({ error: 'Invalid cursor' }, { status: 400 })
          }
          console.error('[GET /api/radio/stations] Failed to load stations:', error)
          return Response.json({ error: 'Internal server error' }, { status: 500 })
        }

        const lastItem = page[page.length - 1]
        const firstItem = page[0]

        const nextCursor = hasMore && lastItem ? encodeCursor(lastItem.id) : null
        const prevCursor = hasPrev && firstItem ? encodeCursor(firstItem.id) : null

        const response: PaginatedResponse<RadioStation> = {
          data: page,
          pagination: {
            nextCursor,
            nextPage: buildNextPageUrl(url, nextCursor),
            prevPage: buildPrevPageUrl(url, prevCursor),
            hasMore,
            pageSize,
          },
        }

        return Response.json(response)
      },
    },
  },
})
