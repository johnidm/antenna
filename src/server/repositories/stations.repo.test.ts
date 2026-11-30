import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { countMock, findManyMock, findUniqueMock, queryRawMock } = vi.hoisted(() => ({
  countMock: vi.fn(),
  findManyMock: vi.fn(),
  findUniqueMock: vi.fn(),
  queryRawMock: vi.fn(),
}))

vi.mock('@/server/db', () => ({
  getDb: () => ({
    radioStation: {
      count: countMock,
      findMany: findManyMock,
      findUnique: findUniqueMock,
    },
    $queryRaw: queryRawMock,
  }),
}))

import { InvalidCursorError } from '@/domain/pagination'
import {
  countStations,
  getRandomStations,
  getRelatedStations,
  getStationById,
  getStationsPaginated,
  listDistinctCountries,
} from '@/server/repositories/stations.repo'

function makeStation(id: string, name: string) {
  return {
    id,
    name,
    country: 'Brazil',
    countryCode: 'BR',
    language: 'portuguese',
    streamUrl: `https://stream.example.com/${id}`,
    homepageUrl: `https://example.com/${id}`,
    logoUrl: null,
    tags: ['rock'],
  }
}

describe('stations repository', () => {
  beforeEach(() => {
    countMock.mockReset()
    findManyMock.mockReset()
    findUniqueMock.mockReset()
    queryRawMock.mockReset()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  describe('countStations & listDistinctCountries', () => {
    it('returns total station count', async () => {
      countMock.mockResolvedValue(62023)
      await expect(countStations()).resolves.toBe(62023)
    })

    it('returns sorted distinct non-null countries', async () => {
      findManyMock.mockResolvedValue([{ country: 'Argentina' }, { country: 'Brazil' }])

      const countries = await listDistinctCountries()

      expect(countries).toEqual(['Argentina', 'Brazil'])
      expect(findManyMock).toHaveBeenCalledWith({
        where: { country: { not: null } },
        select: { country: true },
        distinct: ['country'],
        orderBy: { country: 'asc' },
      })
    })
  })

  describe('getRandomStations', () => {
    it('returns TABLESAMPLE results immediately without fallback queries when enough rows are sampled', async () => {
      const sampled = [makeStation('1', 'Alpha'), makeStation('2', 'Beta')]
      queryRawMock.mockResolvedValue(sampled)

      const result = await getRandomStations(2)

      expect(result).toEqual(sampled)
      expect(queryRawMock).toHaveBeenCalledTimes(1)
      expect(countMock).not.toHaveBeenCalled()
      expect(findManyMock).not.toHaveBeenCalled()
    })

    it('returns empty array without querying rows when fallback table is empty', async () => {
      queryRawMock.mockResolvedValue([])
      countMock.mockResolvedValue(0)

      const result = await getRandomStations(32)

      expect(result).toEqual([])
      expect(countMock).toHaveBeenCalledWith({ where: { streamUrl: { not: null } } })
      expect(findManyMock).not.toHaveBeenCalled()
    })

    it('returns empty array when take is non-positive', async () => {
      const result = await getRandomStations(0)

      expect(result).toEqual([])
      expect(queryRawMock).not.toHaveBeenCalled()
      expect(countMock).not.toHaveBeenCalled()
      expect(findManyMock).not.toHaveBeenCalled()
    })

    it('uses skip 0 in fallback when playable count is smaller than take', async () => {
      const stations = [makeStation('1', 'Alpha'), makeStation('2', 'Beta')]
      queryRawMock.mockResolvedValue([])
      countMock.mockResolvedValue(2)
      findManyMock.mockResolvedValue([...stations])

      const result = await getRandomStations(32)

      expect(result).toHaveLength(2)
      expect(result.map((s) => s.id).sort()).toEqual(['1', '2'])
      expect(findManyMock).toHaveBeenCalledWith({
        where: { streamUrl: { not: null } },
        skip: 0,
        take: 32,
      })
    })

    it('uses skip 0 in fallback when playable count equals take', async () => {
      queryRawMock.mockResolvedValue([])
      countMock.mockResolvedValue(20)
      findManyMock.mockResolvedValue([])

      await getRandomStations(20)

      expect(findManyMock).toHaveBeenCalledWith({
        where: { streamUrl: { not: null } },
        skip: 0,
        take: 20,
      })
    })

    it('bounds fallback randomSkip within [0, count - take] inclusive', async () => {
      queryRawMock.mockResolvedValue([])
      countMock.mockResolvedValue(100)
      findManyMock.mockResolvedValue([])
      vi.spyOn(Math, 'random').mockReturnValue(0.999999)

      await getRandomStations(20)

      expect(findManyMock).toHaveBeenCalledWith({
        where: { streamUrl: { not: null } },
        skip: 80,
        take: 20,
      })
    })
  })

  describe('getStationsPaginated', () => {
    it('returns forward page with hasMore=true and hasPrev=false on first page', async () => {
      const a = makeStation('id-a', 'A')
      const b = makeStation('id-b', 'B')
      const c = makeStation('id-c', 'C')
      findManyMock.mockResolvedValue([a, b, c])

      const result = await getStationsPaginated({
        pageSize: 2,
        sortBy: 'name',
        order: 'asc',
      })

      expect(result).toEqual({
        items: [a, b],
        hasMore: true,
        hasPrev: false,
      })
      expect(findManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ name: 'asc' }, { id: 'asc' }],
          take: 3,
        }),
      )
    })

    it('returns forward middle page with hasPrev=true and hasMore=false at end', async () => {
      const e = makeStation('id-e', 'E')
      const f = makeStation('id-f', 'F')
      findManyMock.mockResolvedValue([e, f])

      const result = await getStationsPaginated({
        pageSize: 2,
        cursorId: 'id-d',
        sortBy: 'name',
        order: 'asc',
      })

      expect(result).toEqual({
        items: [e, f],
        hasMore: false,
        hasPrev: true,
      })
      expect(findManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          cursor: { id: 'id-d' },
          skip: 1,
          take: 3,
        }),
      )
    })

    it('slices lookahead BEFORE reversing on backwards pagination so closest item to beforeId is preserved', async () => {
      const b = makeStation('id-b', 'B')
      const c = makeStation('id-c', 'C')
      const d = makeStation('id-d', 'D')
      findManyMock.mockResolvedValue([d, c, b])

      const result = await getStationsPaginated({
        pageSize: 2,
        beforeId: 'id-e',
        sortBy: 'name',
        order: 'asc',
      })

      expect(result).toEqual({
        items: [c, d],
        hasMore: true,
        hasPrev: true,
      })
      expect(findManyMock).toHaveBeenCalledWith(
        expect.objectContaining({
          orderBy: [{ name: 'desc' }, { id: 'desc' }],
          cursor: { id: 'id-e' },
          skip: 1,
          take: 3,
        }),
      )
    })

    it('handles backwards navigation reaching the very first page (exact pageSize rows)', async () => {
      const a = makeStation('id-a', 'A')
      const b = makeStation('id-b', 'B')
      findManyMock.mockResolvedValue([b, a])

      const result = await getStationsPaginated({
        pageSize: 2,
        beforeId: 'id-c',
        sortBy: 'name',
        order: 'asc',
      })

      expect(result).toEqual({
        items: [a, b],
        hasMore: true,
        hasPrev: false,
      })
    })

    it('handles backwards navigation with fewer than pageSize rows or empty result', async () => {
      const a = makeStation('id-a', 'A')
      findManyMock.mockResolvedValueOnce([a]).mockResolvedValueOnce([])

      const partial = await getStationsPaginated({
        pageSize: 2,
        beforeId: 'id-b',
        sortBy: 'name',
        order: 'asc',
      })
      expect(partial).toEqual({ items: [a], hasMore: true, hasPrev: false })

      const empty = await getStationsPaginated({
        pageSize: 2,
        beforeId: 'id-a',
        sortBy: 'name',
        order: 'asc',
      })
      expect(empty).toEqual({ items: [], hasMore: false, hasPrev: false })
    })

    it('maps Prisma P2025 record-not-found on cursor to InvalidCursorError', async () => {
      findManyMock.mockRejectedValue(
        Object.assign(new Error('Record not found'), { code: 'P2025' }),
      )

      await expect(
        getStationsPaginated({
          pageSize: 20,
          cursorId: 'missing-id',
          sortBy: 'name',
          order: 'asc',
        }),
      ).rejects.toBeInstanceOf(InvalidCursorError)
    })
  })

  describe('getStationById & getRelatedStations', () => {
    it('looks up a single station by id', async () => {
      const station = makeStation('st-1', 'Alpha')
      findUniqueMock.mockResolvedValue(station)

      await expect(getStationById('st-1')).resolves.toEqual(station)
      expect(findUniqueMock).toHaveBeenCalledWith({ where: { id: 'st-1' } })
    })

    it('ranks related playable stations by overlapping tags and country', async () => {
      const source = { ...makeStation('st-src', 'Source'), tags: ['jazz', 'mpb'] }
      const countryOnly = { ...makeStation('st-1', 'Country Only'), tags: ['news'] }
      const tagAndCountry = { ...makeStation('st-2', 'Best Match'), tags: ['jazz', 'mpb'] }
      const oneTag = {
        ...makeStation('st-3', 'One Tag'),
        country: 'France',
        language: 'french',
        tags: ['jazz'],
      }
      // Separate affinity queries: tags first, then country
      findManyMock
        .mockResolvedValueOnce([oneTag, tagAndCountry])
        .mockResolvedValueOnce([countryOnly, tagAndCountry])

      const related = await getRelatedStations(source, 2)

      expect(related.map((s) => s.id)).toEqual(['st-2', 'st-3'])
      expect(findManyMock).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({
          where: {
            id: { not: 'st-src' },
            streamUrl: { not: null },
            tags: { hasSome: ['jazz', 'mpb'] },
          },
          take: 6,
        }),
      )
      expect(findManyMock).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          where: {
            id: { not: 'st-src' },
            streamUrl: { not: null },
            country: 'Brazil',
          },
          take: 6,
        }),
      )
    })

    it('keeps strong tag matches that would be truncated by an alphabetical country pool', async () => {
      const source = { ...makeStation('st-src', 'Source'), tags: ['jazz'] }
      const earlyCountryOnly = {
        ...makeStation('st-a', 'Alpha News'),
        tags: ['news'],
      }
      const lateTagMatch = {
        ...makeStation('st-z', 'ZZ Jazz Club'),
        country: 'France',
        language: 'french',
        tags: ['jazz'],
      }

      findManyMock.mockResolvedValueOnce([lateTagMatch]).mockResolvedValueOnce([earlyCountryOnly])

      const related = await getRelatedStations(source, 1)

      expect(related.map((s) => s.id)).toEqual(['st-z'])
    })

    it('short-circuits without querying when station has no tags, country, or language', async () => {
      const isolated = {
        ...makeStation('st-iso', 'Isolated'),
        country: null,
        language: null,
        tags: [],
      }

      await expect(getRelatedStations(isolated, 4)).resolves.toEqual([])
      expect(findManyMock).not.toHaveBeenCalled()
    })
  })
})
