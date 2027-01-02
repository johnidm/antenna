import { beforeEach, describe, expect, it, vi } from 'vitest'

const {
  countStationsMock,
  listCountriesMock,
  getRandomStationMock,
  getRandomStationsMock,
  getStationsPaginatedMock,
  getStationByIdMock,
  getStationBySlugMock,
  getRelatedStationsMock,
  getDailyStationCandidatesMock,
  probeLogoUrlMock,
  probeStreamUrlMock,
} = vi.hoisted(() => ({
  countStationsMock: vi.fn(),
  listCountriesMock: vi.fn(),
  getRandomStationMock: vi.fn(),
  getRandomStationsMock: vi.fn(),
  getStationsPaginatedMock: vi.fn(),
  getStationByIdMock: vi.fn(),
  getStationBySlugMock: vi.fn(),
  getRelatedStationsMock: vi.fn(),
  getDailyStationCandidatesMock: vi.fn(),
  probeLogoUrlMock: vi.fn(),
  probeStreamUrlMock: vi.fn(),
}))

vi.mock('@/server/repositories/stations.server', () => ({
  countStations: countStationsMock,
  listCountries: listCountriesMock,
  getRandomStation: getRandomStationMock,
  getRandomStations: getRandomStationsMock,
  getStationsPaginated: getStationsPaginatedMock,
  getStationById: getStationByIdMock,
  getStationBySlug: getStationBySlugMock,
  getRelatedStations: getRelatedStationsMock,
  getDailyStationCandidates: getDailyStationCandidatesMock,
}))

vi.mock('@/server/url-probe.server', () => ({
  probeLogoUrl: probeLogoUrlMock,
  probeStreamUrl: probeStreamUrlMock,
}))

import { InvalidCursorError } from '@/domain/pagination'
import {
  getDailyDiscovery,
  getRandomStationForUi,
  getStationProfile,
  listStationsForUi,
  resetDailyDiscoveryCacheForTesting,
} from '@/server/services/stations.server'

describe('stations service', () => {
  beforeEach(() => {
    countStationsMock.mockReset()
    listCountriesMock.mockReset()
    getRandomStationMock.mockReset()
    getRandomStationsMock.mockReset()
    getStationsPaginatedMock.mockReset()
    getStationByIdMock.mockReset()
    getRelatedStationsMock.mockReset()
    getDailyStationCandidatesMock.mockReset()
    probeLogoUrlMock.mockReset().mockResolvedValue(true)
    probeStreamUrlMock.mockReset().mockResolvedValue(true)
    resetDailyDiscoveryCacheForTesting()
  })

  const candidate = (id: string) => ({
    id,
    logoUrl: `https://example.com/${id}.png`,
    streamUrl: `https://stream.example.com/${id}`,
  })
  const DAY = new Date('2026-12-11T15:30:00Z')

  it('returns the daily station with its expiry at the next UTC midnight', async () => {
    getDailyStationCandidatesMock.mockResolvedValueOnce([candidate('st-1')])
    await expect(getDailyDiscovery(DAY)).resolves.toEqual({
      station: candidate('st-1'),
      expiresAt: '2026-12-12T00:00:00.000Z',
    })
    expect(getDailyStationCandidatesMock).toHaveBeenCalledWith(
      Date.UTC(2026, 11, 11) / 86_400_000,
      6,
    )
    expect(probeLogoUrlMock).toHaveBeenCalledWith('https://example.com/st-1.png')
    expect(probeStreamUrlMock).toHaveBeenCalledWith('https://stream.example.com/st-1')
  })

  it('skips candidates whose logo or stream fails, keeping candidate order', async () => {
    getDailyStationCandidatesMock.mockResolvedValueOnce(
      ['st-bad-logo', 'st-bad-stream', 'st-ok', 'st-also-ok'].map(candidate),
    )
    probeLogoUrlMock.mockImplementation(async (url: string) => !url.includes('bad-logo'))
    probeStreamUrlMock.mockImplementation(async (url: string) => {
      // The later candidate answers first; order must still win.
      if (url.includes('also-ok')) return true
      await new Promise((resolve) => setTimeout(resolve, 5))
      return !url.includes('bad-stream')
    })
    await expect(getDailyDiscovery(DAY)).resolves.toMatchObject({ station: { id: 'st-ok' } })
  })

  it('caches the pick for the day and shares concurrent probe runs', async () => {
    getDailyStationCandidatesMock.mockResolvedValue([candidate('st-1')])
    const [a, b] = await Promise.all([getDailyDiscovery(DAY), getDailyDiscovery(DAY)])
    expect(a).toEqual(b)
    await getDailyDiscovery(new Date('2026-12-11T23:59:00Z'))
    expect(getDailyStationCandidatesMock).toHaveBeenCalledTimes(1)
    expect(probeStreamUrlMock).toHaveBeenCalledTimes(1)

    await getDailyDiscovery(new Date('2026-12-12T00:00:00Z'))
    expect(getDailyStationCandidatesMock).toHaveBeenCalledTimes(2)
  })

  it('falls back to the first candidate when all fail, and retries later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(DAY)
      getDailyStationCandidatesMock.mockResolvedValue([candidate('st-1'), candidate('st-2')])
      probeStreamUrlMock.mockResolvedValue(false)
      await expect(getDailyDiscovery(DAY)).resolves.toMatchObject({ station: { id: 'st-1' } })

      vi.setSystemTime(DAY.getTime() + 5 * 60_000)
      await getDailyDiscovery(DAY)
      expect(getDailyStationCandidatesMock).toHaveBeenCalledTimes(1)

      vi.setSystemTime(DAY.getTime() + 11 * 60_000)
      probeStreamUrlMock.mockImplementation(async (url: string) => url.endsWith('st-2'))
      await expect(getDailyDiscovery(DAY)).resolves.toMatchObject({ station: { id: 'st-2' } })
      expect(getDailyStationCandidatesMock).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('returns no daily station when none exists or the lookup fails', async () => {
    getDailyStationCandidatesMock.mockResolvedValueOnce([])
    await expect(getDailyDiscovery(DAY)).resolves.toBeNull()

    resetDailyDiscoveryCacheForTesting()
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    getDailyStationCandidatesMock.mockRejectedValueOnce(new Error('db'))
    await expect(getDailyDiscovery(DAY)).resolves.toBeNull()
    consoleError.mockRestore()

    // Failures are not cached.
    getDailyStationCandidatesMock.mockResolvedValueOnce([candidate('st-1')])
    await expect(getDailyDiscovery(DAY)).resolves.toMatchObject({ station: { id: 'st-1' } })
  })

  it('uses discovery random mode when query, country, and cursorId are absent', async () => {
    getRandomStationsMock.mockResolvedValue([])

    const result = await listStationsForUi({ pageSize: 32 })

    expect(result).toEqual({
      ok: true,
      items: [],
      hasMore: false,
      hasPrev: false,
    })
    expect(getRandomStationsMock).toHaveBeenCalledWith(32)
    expect(getStationsPaginatedMock).not.toHaveBeenCalled()
  })

  it('reports more discovery stations only when the random sample fills the page', async () => {
    getRandomStationsMock.mockResolvedValueOnce([{ id: 'st-1' }, { id: 'st-2' }])
    await expect(listStationsForUi({ pageSize: 2 })).resolves.toMatchObject({ hasMore: true })

    getRandomStationsMock.mockResolvedValueOnce([{ id: 'st-1' }])
    await expect(listStationsForUi({ pageSize: 2 })).resolves.toMatchObject({ hasMore: false })
  })

  it('uses paginated sorted search when query or country is provided', async () => {
    getStationsPaginatedMock.mockResolvedValue({
      items: [],
      hasMore: true,
      hasPrev: false,
    })

    const result = await listStationsForUi({
      query: 'rock',
      country: 'Brazil',
      pageSize: 32,
    })

    expect(result).toEqual({
      ok: true,
      items: [],
      hasMore: true,
      hasPrev: false,
    })
    expect(getStationsPaginatedMock).toHaveBeenCalledWith({
      query: 'rock',
      country: 'Brazil',
      cursorId: undefined,
      pageSize: 32,
      sortBy: 'name',
      order: 'asc',
    })
  })

  it('sanitizes database errors and never exposes internal messages to clients', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    getStationsPaginatedMock.mockRejectedValue(
      new Error('sqlite: unable to open database file /internal/path/stations.sqlite'),
    )

    const result = await listStationsForUi({ query: 'rock', pageSize: 20 })

    expect(result).toEqual({
      ok: false,
      error: 'Failed to load stations',
    })
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1)
    consoleErrorSpy.mockRestore()
  })

  it('maps InvalidCursorError to safe Invalid cursor response', async () => {
    getStationsPaginatedMock.mockRejectedValue(new InvalidCursorError())

    const result = await listStationsForUi({
      cursorId: '01950f4b-7c1d-7a2e-8b3f-123456789abc',
      pageSize: 20,
    })

    expect(result).toEqual({
      ok: false,
      error: 'Invalid cursor',
    })
  })

  it('passes tag filter to getStationsPaginated in listStationsForUi', async () => {
    getStationsPaginatedMock.mockResolvedValue({ items: [], hasMore: false, hasPrev: false })

    await listStationsForUi({ tag: 'jazz', pageSize: 32 })

    expect(getRandomStationsMock).not.toHaveBeenCalled()
    expect(getStationsPaginatedMock).toHaveBeenCalledWith({
      query: undefined,
      country: undefined,
      tag: 'jazz',
      cursorId: undefined,
      pageSize: 32,
      sortBy: 'name',
      order: 'asc',
    })
  })

  it('loads station profile with related stations and handles not_found and errors safely', async () => {
    const station = {
      id: 'st-1',
      name: 'Nova FM',
      country: 'Brazil',
      countryCode: 'BR',
      language: 'portuguese',
      streamUrl: 'https://stream.example.com/nova',
      homepageUrl: 'https://nova.example.com',
      logoUrl: null,
      tags: ['jazz'],
    }
    const related = [{ ...station, id: 'st-2', name: 'Jazz BR' }]

    getStationByIdMock.mockResolvedValueOnce(station)
    getRelatedStationsMock.mockResolvedValueOnce(related)
    await expect(getStationProfile('st-1')).resolves.toEqual({
      ok: true,
      station,
      relatedStations: related,
    })

    // Slug hit skips the legacy id lookup
    getStationByIdMock.mockClear()
    getStationBySlugMock.mockResolvedValueOnce(station)
    getRelatedStationsMock.mockResolvedValueOnce(related)
    await expect(getStationProfile('nova-jazz')).resolves.toEqual({
      ok: true,
      station,
      relatedStations: related,
    })
    expect(getStationBySlugMock).toHaveBeenLastCalledWith('nova-jazz')
    expect(getStationByIdMock).not.toHaveBeenCalled()

    // Missing station => not_found
    getStationByIdMock.mockResolvedValueOnce(null)
    await expect(getStationProfile('missing')).resolves.toEqual({
      ok: false,
      reason: 'not_found',
      error: 'Station not found',
    })

    // Related query failure degrades gracefully to empty list
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    getStationByIdMock.mockResolvedValueOnce(station)
    getRelatedStationsMock.mockRejectedValueOnce(new Error('related timeout'))
    await expect(getStationProfile('st-1')).resolves.toEqual({
      ok: true,
      station,
      relatedStations: [],
    })

    // Primary lookup failure returns sanitized error
    getStationByIdMock.mockRejectedValueOnce(new Error('secret db failure'))
    await expect(getStationProfile('st-1')).resolves.toEqual({
      ok: false,
      reason: 'error',
      error: 'Failed to load station',
    })
    consoleErrorSpy.mockRestore()
  })

  it('loads a random station for UI, falls back globally on empty filter, and sanitizes errors', async () => {
    const station = {
      id: 'st-rand',
      name: 'Random FM',
      country: 'Brazil',
      countryCode: 'BR',
      language: 'portuguese',
      streamUrl: 'https://stream.example.com/random',
      homepageUrl: null,
      logoUrl: null,
      tags: ['jazz'],
    }

    // Filtered match
    getRandomStationMock.mockResolvedValueOnce(station)
    await expect(
      getRandomStationForUi({ country: 'Brazil', excludeId: 'st-prev' }),
    ).resolves.toEqual({ ok: true, station })
    expect(getRandomStationMock).toHaveBeenCalledWith({
      country: 'Brazil',
      excludeId: 'st-prev',
    })

    // Empty filter match falls back to global catalog
    getRandomStationMock.mockResolvedValueOnce(null).mockResolvedValueOnce(station)
    await expect(
      getRandomStationForUi({ country: 'Atlantis', excludeId: 'st-prev' }),
    ).resolves.toEqual({ ok: true, station })
    expect(getRandomStationMock).toHaveBeenLastCalledWith({ excludeId: 'st-prev' })

    // No playable station anywhere -> not_found
    getRandomStationMock.mockResolvedValueOnce(null)
    await expect(getRandomStationForUi({})).resolves.toEqual({
      ok: false,
      reason: 'not_found',
      error: 'No playable station found',
    })

    // Internal DB error -> sanitized error
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    getRandomStationMock.mockRejectedValueOnce(new Error('sqlite internal path'))
    await expect(getRandomStationForUi({ tag: 'jazz' })).resolves.toEqual({
      ok: false,
      reason: 'error',
      error: 'Failed to load random station',
    })
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1)
    consoleErrorSpy.mockRestore()
  })
})
