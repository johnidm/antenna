import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getStationNowPlayingMock } = vi.hoisted(() => ({
  getStationNowPlayingMock: vi.fn(),
}))

vi.mock('@/server/services/now-playing.server', () => ({
  getStationNowPlaying: getStationNowPlayingMock,
}))

import { handleGetNowPlayingRequest } from '@/server/handlers/now-playing.server'

describe('GET /api/radio/now-playing handler', () => {
  beforeEach(() => {
    getStationNowPlayingMock.mockReset()
  })

  it('returns 400 when stationId is missing or invalid', async () => {
    const missing = await handleGetNowPlayingRequest(
      new URL('https://antenna.show/api/radio/now-playing'),
    )
    expect(missing.status).toBe(400)
    expect(await missing.json()).toEqual({ error: 'Invalid stationId' })

    const invalid = await handleGetNowPlayingRequest(
      new URL('https://antenna.show/api/radio/now-playing?stationId=bad%20id!'),
    )
    expect(invalid.status).toBe(400)
    expect(getStationNowPlayingMock).not.toHaveBeenCalled()
  })

  it('returns 404 when the station is not found', async () => {
    getStationNowPlayingMock.mockResolvedValue(null)

    const res = await handleGetNowPlayingRequest(
      new URL('https://antenna.show/api/radio/now-playing?stationId=st-unknown'),
    )
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ error: 'Station not found' })
  })

  it('returns 200 with metadata payload and short cache headers', async () => {
    const payload = {
      stationId: 'st-1',
      supported: true,
      nowPlaying: {
        raw: 'Miles Davis - So What',
        artist: 'Miles Davis',
        title: 'So What',
      },
    }
    getStationNowPlayingMock.mockResolvedValue(payload)

    const res = await handleGetNowPlayingRequest(
      new URL('https://antenna.show/api/radio/now-playing?stationId=st-1'),
    )

    expect(res.status).toBe(200)
    expect(res.headers.get('access-control-allow-origin')).toBe('*')
    expect(res.headers.get('cache-control')).toBe('public, max-age=10, s-maxage=15')
    expect(await res.json()).toEqual({ data: payload })
  })

  it('returns 500 when the service throws unexpectedly', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    getStationNowPlayingMock.mockRejectedValue(new Error('SQLite read failed'))

    const res = await handleGetNowPlayingRequest(
      new URL('https://antenna.show/api/radio/now-playing?stationId=st-1'),
    )

    expect(res.status).toBe(500)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({ error: 'Internal server error' })
    errorSpy.mockRestore()
  })
})
