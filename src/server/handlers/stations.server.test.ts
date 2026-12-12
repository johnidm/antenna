import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getRandomStationForApiMock, listStationsForApiMock } = vi.hoisted(() => ({
  getRandomStationForApiMock: vi.fn(),
  listStationsForApiMock: vi.fn(),
}))

vi.mock('@/server/services/stations.server', () => ({
  getRandomStationForApi: getRandomStationForApiMock,
  listStationsForApi: listStationsForApiMock,
}))

import { encodeCursor, InvalidCursorError } from '@/domain/pagination'
import type { Station } from '@/domain/station'
import {
  handleGetRandomStationRequest,
  handleGetStationsRequest,
} from '@/server/handlers/stations.server'

function makeStation(id: string, name: string): Station {
  return {
    id,
    name,
    slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    country: 'Brazil',
    countryCode: 'BR',
    language: 'portuguese',
    streamUrl: `https://stream.example.com/${id}`,
    homepageUrl: `https://example.com/${id}`,
    logoUrl: null,
    tags: ['rock'],
  }
}

describe('GET /api/radio/stations handler', () => {
  beforeEach(() => {
    listStationsForApiMock.mockReset()
  })

  it('uses defaults, returns canonical prevPage/nextPage shape, and sets cache + CORS headers', async () => {
    const first = makeStation('01950f4b-7c1d-7a2e-8b3f-000000000001', 'Alpha FM')
    const second = makeStation('01950f4b-7c1d-7a2e-8b3f-000000000002', 'Beta FM')
    listStationsForApiMock.mockResolvedValue({
      items: [first, second],
      hasMore: true,
      hasPrev: false,
    })

    const res = await handleGetStationsRequest(new URL('https://antenna.show/api/radio/stations'))

    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(res.headers.get('cache-control')).toContain('s-maxage=300')

    const body = await res.json()
    expect(body).toEqual({
      data: [first, second],
      pagination: {
        nextCursor: encodeCursor(second.id),
        nextPage: `https://antenna.show/api/radio/stations?cursor=${encodeURIComponent(encodeCursor(second.id))}`,
        prevPage: null,
        hasMore: true,
        pageSize: 20,
      },
    })
    expect('previousPage' in body.pagination).toBe(false)
    expect(listStationsForApiMock).toHaveBeenCalledWith({
      pageSize: 20,
      cursorId: undefined,
      beforeId: undefined,
      sortBy: 'name',
      order: 'asc',
      query: undefined,
      country: undefined,
      language: undefined,
      tag: undefined,
    })
  })

  it('forwards q text search and filters, clamps pageSize, and preserves q in page URLs', async () => {
    const station = makeStation('01950f4b-7c1d-7a2e-8b3f-000000000010', 'Rock FM')
    listStationsForApiMock.mockResolvedValue({
      items: [station],
      hasMore: true,
      hasPrev: true,
    })

    const cursor = encodeCursor('01950f4b-7c1d-7a2e-8b3f-000000000009')
    const res = await handleGetStationsRequest(
      new URL(
        `https://antenna.show/api/radio/stations?q=%20rock%20&country=Brazil&language=portuguese&tag=rock&sortBy=country&order=desc&pageSize=999&cursor=${encodeURIComponent(cursor)}`,
      ),
    )

    expect(res.status).toBe(200)
    expect(listStationsForApiMock).toHaveBeenCalledWith({
      pageSize: 100,
      cursorId: '01950f4b-7c1d-7a2e-8b3f-000000000009',
      beforeId: undefined,
      sortBy: 'country',
      order: 'desc',
      query: 'rock',
      country: 'Brazil',
      language: 'portuguese',
      tag: 'rock',
    })

    const body = await res.json()
    const nextUrl = new URL(body.pagination.nextPage)
    const prevUrl = new URL(body.pagination.prevPage)
    expect(nextUrl.searchParams.get('q')).toBe(' rock ')
    expect(nextUrl.searchParams.get('cursor')).toBe(encodeCursor(station.id))
    expect(nextUrl.searchParams.get('before')).toBeNull()
    expect(prevUrl.searchParams.get('q')).toBe(' rock ')
    expect(prevUrl.searchParams.get('before')).toBe(encodeCursor(station.id))
    expect(prevUrl.searchParams.get('cursor')).toBeNull()
  })

  it('returns 400 JSON on invalid cursor or before parameter', async () => {
    const badCursorRes = await handleGetStationsRequest(
      new URL('https://antenna.show/api/radio/stations?cursor=%%%bad%%%'),
    )
    expect(badCursorRes.status).toBe(400)
    expect(await badCursorRes.json()).toEqual({ error: 'Invalid cursor' })
    expect(listStationsForApiMock).not.toHaveBeenCalled()

    const badBeforeRes = await handleGetStationsRequest(
      new URL('https://antenna.show/api/radio/stations?before=%%%bad%%%'),
    )
    expect(badBeforeRes.status).toBe(400)
    expect(await badBeforeRes.json()).toEqual({ error: 'Invalid before cursor' })
  })

  it('returns 400 when repository rejects missing cursor with InvalidCursorError', async () => {
    listStationsForApiMock.mockRejectedValue(new InvalidCursorError())
    const cursor = encodeCursor('01950f4b-7c1d-7a2e-8b3f-000000000999')

    const res = await handleGetStationsRequest(
      new URL(`https://antenna.show/api/radio/stations?cursor=${encodeURIComponent(cursor)}`),
    )

    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'Invalid cursor' })
  })

  it('returns sanitized 500 JSON error when database fails unexpectedly', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    listStationsForApiMock.mockRejectedValue(new Error('secret database connection string'))

    const res = await handleGetStationsRequest(new URL('https://antenna.show/api/radio/stations'))

    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'Internal server error' })
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1)
    consoleErrorSpy.mockRestore()
  })
})

describe('GET /api/radio/random handler', () => {
  beforeEach(() => {
    getRandomStationForApiMock.mockReset()
  })

  it('returns a single random station wrapped in { data } with CORS and no-store headers', async () => {
    const station = makeStation('01950f4b-7c1d-7a2e-8b3f-000000000042', 'Surprise FM')
    getRandomStationForApiMock.mockResolvedValue(station)

    const res = await handleGetRandomStationRequest(
      new URL('https://antenna.show/api/radio/random'),
    )

    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ data: station })
    expect(getRandomStationForApiMock).toHaveBeenCalledWith({
      country: undefined,
      language: undefined,
      tag: undefined,
    })
  })

  it('normalizes and forwards optional country, language, and tag filters and ignores blank values', async () => {
    const station = makeStation('01950f4b-7c1d-7a2e-8b3f-000000000043', 'Jazz FM')
    getRandomStationForApiMock.mockResolvedValue(station)

    const res = await handleGetRandomStationRequest(
      new URL(
        'https://antenna.show/api/radio/random?country=%20Brazil%20&language=%20%20&tag=%20jazz%20',
      ),
    )

    expect(res.status).toBe(200)
    expect(getRandomStationForApiMock).toHaveBeenCalledWith({
      country: 'Brazil',
      language: undefined,
      tag: 'jazz',
    })
  })

  it('returns 404 JSON with CORS and no-store headers when no station matches', async () => {
    getRandomStationForApiMock.mockResolvedValue(null)

    const res = await handleGetRandomStationRequest(
      new URL('https://antenna.show/api/radio/random?country=Atlantis'),
    )

    expect(res.status).toBe(404)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ error: 'No matching station found' })
  })

  it('returns sanitized 500 JSON with CORS headers when service fails unexpectedly', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    getRandomStationForApiMock.mockRejectedValue(new Error('secret sqlite error'))

    const res = await handleGetRandomStationRequest(
      new URL('https://antenna.show/api/radio/random'),
    )

    expect(res.status).toBe(500)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(await res.json()).toEqual({ error: 'Internal server error' })
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1)
    consoleErrorSpy.mockRestore()
  })
})
