import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getRandomStationsMock, getStationsPaginatedMock, countMock, findManyMock } = vi.hoisted(
  () => ({
    getRandomStationsMock: vi.fn(),
    getStationsPaginatedMock: vi.fn(),
    countMock: vi.fn(),
    findManyMock: vi.fn(),
  }),
)

vi.mock('@tanstack/react-start', () => ({
  createServerFn: () => {
    let validator: ((input: unknown) => unknown) | undefined
    const builder = {
      inputValidator(fn: (input: unknown) => unknown) {
        validator = fn
        return builder
      },
      handler(fn: (ctx: { data: unknown }) => unknown) {
        return async (args?: { data?: unknown }) => {
          const data = validator ? validator(args?.data) : args?.data
          return fn({ data })
        }
      },
    }
    return builder
  },
}))

vi.mock('@/lib/db', () => ({
  db: {
    radioStation: {
      count: countMock,
      findMany: findManyMock,
    },
  },
}))

vi.mock('@/lib/repositories/stations', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/repositories/stations')>()
  return {
    ...actual,
    getRandomStations: getRandomStationsMock,
    getStationsPaginated: getStationsPaginatedMock,
  }
})

import { InvalidCursorError } from '@/lib/repositories/stations'
import { fetchStations } from '@/lib/services/stations'

describe('fetchStations server function', () => {
  beforeEach(() => {
    getRandomStationsMock.mockReset()
    getStationsPaginatedMock.mockReset()
  })

  it('clamps unbounded pageSize to 100 before calling repository', async () => {
    getRandomStationsMock.mockResolvedValue([])

    const result = await fetchStations({ data: { pageSize: 999999 } })

    expect(result).toEqual({
      ok: true,
      items: [],
      hasMore: false,
      hasPrev: false,
    })
    expect(getRandomStationsMock).toHaveBeenCalledWith(100)
  })

  it('sanitizes database errors and never exposes internal messages to clients', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    getStationsPaginatedMock.mockRejectedValue(
      new Error('prisma: connection refused at postgresql://user:secret@db.internal:5432/antenna'),
    )

    const result = await fetchStations({ data: { query: 'rock', pageSize: 20 } })

    expect(result).toEqual({
      ok: false,
      error: 'Failed to load stations',
    })
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1)
    consoleErrorSpy.mockRestore()
  })

  it('returns safe Invalid cursor error when repository throws InvalidCursorError', async () => {
    getStationsPaginatedMock.mockRejectedValue(new InvalidCursorError())

    const result = await fetchStations({
      data: { cursorId: '01950f4b-7c1d-7a2e-8b3f-123456789abc', pageSize: 20 },
    })

    expect(result).toEqual({
      ok: false,
      error: 'Invalid cursor',
    })
  })
})
