import { createServerFn } from '@tanstack/react-start'
import { db } from '@/lib/db'
import {
  InvalidCursorError,
  getRandomStations,
  getStationsPaginated,
} from '@/lib/repositories/stations'
import { validateFetchStationsInput } from '@/lib/validation'

export const fetchStationCount = createServerFn({ method: 'GET' }).handler(async () => {
  return db.radioStation.count()
})

export const fetchCountries = createServerFn({ method: 'GET' }).handler(async () => {
  const rows = await db.radioStation.findMany({
    where: { country: { not: null } },
    select: { country: true },
    distinct: ['country'],
    orderBy: { country: 'asc' },
  })
  return rows.map((r) => r.country as string)
})

export const fetchStations = createServerFn({ method: 'GET' })
  .inputValidator(validateFetchStationsInput)
  .handler(async ({ data }) => {
    try {
      const { query, country, cursorId, pageSize } = data

      // No query, no country filter, no pagination cursor => random stations (discovery mode)
      if (!query && !country && !cursorId) {
        const items = await getRandomStations(pageSize)
        return {
          ok: true as const,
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
        ok: true as const,
        items: result.items,
        hasMore: result.hasMore,
        hasPrev: result.hasPrev,
      }
    } catch (e) {
      if (e instanceof InvalidCursorError) {
        return {
          ok: false as const,
          error: 'Invalid cursor',
        }
      }
      console.error('[fetchStations] Failed to load stations:', e)
      return {
        ok: false as const,
        error: 'Failed to load stations',
      }
    }
  })
