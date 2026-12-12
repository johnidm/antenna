import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'

const { getStationByIdMock, fetchIcyMetadataMock } = vi.hoisted(() => ({
  getStationByIdMock: vi.fn(),
  fetchIcyMetadataMock: vi.fn(),
}))

vi.mock('@/server/repositories/stations.server', () => ({
  getStationById: getStationByIdMock,
}))

vi.mock('@/server/icy.server', () => ({
  fetchIcyMetadata: fetchIcyMetadataMock,
}))

import { clearNowPlayingCache, getStationNowPlaying } from '@/server/services/now-playing.server'

const sampleStation: Station = {
  id: '01950f4b-7c1d-7a2e-8b3f-000000000001',
  name: 'Nova FM',
  slug: 'nova-fm',
  country: 'Brazil',
  countryCode: 'BR',
  language: 'portuguese',
  streamUrl: 'https://stream.example.com/nova',
  homepageUrl: null,
  logoUrl: null,
  tags: ['jazz'],
}

describe('getStationNowPlaying', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
    clearNowPlayingCache()
    getStationByIdMock.mockReset()
    fetchIcyMetadataMock.mockReset()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('returns null when the station does not exist', async () => {
    getStationByIdMock.mockResolvedValue(null)
    expect(await getStationNowPlaying(sampleStation.id)).toBeNull()
    expect(fetchIcyMetadataMock).not.toHaveBeenCalled()
  })

  it('fetches, parses, and caches supported ICY metadata and streamInfo for 15s', async () => {
    const streamInfo = {
      codec: 'MP3',
      bitrateKbps: 192,
      sampleRateHz: 44100,
      channels: 2,
      genre: 'Jazz',
      description: null,
      icyName: null,
    }
    getStationByIdMock.mockResolvedValue(sampleStation)
    fetchIcyMetadataMock.mockResolvedValue({
      supported: true,
      rawTitle: 'Miles Davis - So What',
      streamInfo,
      transient: false,
    })

    const first = await getStationNowPlaying(sampleStation.id)
    expect(first).toEqual({
      stationId: sampleStation.id,
      supported: true,
      nowPlaying: {
        raw: 'Miles Davis - So What',
        artist: 'Miles Davis',
        title: 'So What',
      },
      streamInfo,
      transient: false,
    })

    // Cached within 15s
    vi.advanceTimersByTime(10_000)
    const second = await getStationNowPlaying(sampleStation.id)
    expect(second).toEqual(first)
    expect(fetchIcyMetadataMock).toHaveBeenCalledTimes(1)

    // Expires after 15s
    vi.advanceTimersByTime(6_000)
    fetchIcyMetadataMock.mockResolvedValue({
      supported: true,
      rawTitle: 'Bill Evans - Waltz for Debby',
      transient: false,
    })
    const third = await getStationNowPlaying(sampleStation.id)
    expect(third?.nowPlaying?.title).toBe('Waltz for Debby')
    expect(fetchIcyMetadataMock).toHaveBeenCalledTimes(2)
  })

  it('deduplicates concurrent in-flight requests for the same station', async () => {
    getStationByIdMock.mockResolvedValue(sampleStation)
    let resolveIcy!: (value: {
      supported: boolean
      rawTitle: string | null
      transient: boolean
    }) => void
    fetchIcyMetadataMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveIcy = resolve
        }),
    )

    const p1 = getStationNowPlaying(sampleStation.id)
    const p2 = getStationNowPlaying(sampleStation.id)

    await Promise.resolve()
    resolveIcy({ supported: true, rawTitle: 'Daft Punk - Voyager', transient: false })

    const [r1, r2] = await Promise.all([p1, p2])
    expect(r1).toEqual(r2)
    expect(fetchIcyMetadataMock).toHaveBeenCalledTimes(1)
  })

  it('caches unsupported stations for 30s and returns supported: false when streamUrl is missing', async () => {
    getStationByIdMock.mockResolvedValue({ ...sampleStation, streamUrl: null })

    const first = await getStationNowPlaying(sampleStation.id)
    expect(first).toEqual({
      stationId: sampleStation.id,
      supported: false,
      nowPlaying: null,
      streamInfo: null,
      transient: false,
    })

    vi.advanceTimersByTime(25_000)
    await getStationNowPlaying(sampleStation.id)
    expect(getStationByIdMock).toHaveBeenCalledTimes(1)
  })

  it('caches transient probe failures briefly so the client retries soon', async () => {
    getStationByIdMock.mockResolvedValue(sampleStation)
    fetchIcyMetadataMock.mockResolvedValue({ supported: false, rawTitle: null, transient: true })

    const first = await getStationNowPlaying(sampleStation.id)
    expect(first).toEqual({
      stationId: sampleStation.id,
      supported: false,
      nowPlaying: null,
      streamInfo: null,
      transient: true,
    })

    // Still cached just under the short transient TTL
    vi.advanceTimersByTime(4_000)
    await getStationNowPlaying(sampleStation.id)
    expect(fetchIcyMetadataMock).toHaveBeenCalledTimes(1)

    // Expires quickly, unlike a genuinely unsupported result
    vi.advanceTimersByTime(2_000)
    await getStationNowPlaying(sampleStation.id)
    expect(fetchIcyMetadataMock).toHaveBeenCalledTimes(2)
  })
})
