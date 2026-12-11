import { Readable } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { openStationStreamMock } = vi.hoisted(() => ({ openStationStreamMock: vi.fn() }))

vi.mock('@/server/services/stream-proxy.server', () => ({
  openStationStream: openStationStreamMock,
}))

import { handleGetStreamRequest } from '@/server/handlers/stream-proxy.server'

function makeRequest(headers: Record<string, string>, query = '?stationId=st-1'): Request {
  return new Request(`https://stream.antenna.show/api/radio/stream${query}`, { headers })
}

const fromSite = { origin: 'https://antenna.show' }

describe('GET /api/radio/stream handler', () => {
  beforeEach(() => {
    vi.stubEnv('STREAM_PROXY_ENABLED', 'true')
    openStationStreamMock.mockReset()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('is off unless enabled', async () => {
    vi.stubEnv('STREAM_PROXY_ENABLED', '')
    expect((await handleGetStreamRequest(makeRequest(fromSite))).status).toBe(404)
    expect(openStationStreamMock).not.toHaveBeenCalled()
  })

  it.each([
    ['another site', { origin: 'https://evil.example' }],
    ['a lookalike referer', { referer: 'https://antenna.show.evil.example/' }],
    ['no origin or referer', {}],
  ])('rejects %s', async (_label, headers) => {
    const res = await handleGetStreamRequest(makeRequest(headers as Record<string, string>))
    expect(res.status).toBe(403)
    expect(openStationStreamMock).not.toHaveBeenCalled()
  })

  it('rejects an invalid station id', async () => {
    const res = await handleGetStreamRequest(makeRequest(fromSite, '?stationId=http://x/'))
    expect(res.status).toBe(400)
  })

  it.each([[fromSite], [{ referer: 'https://antenna.show/stations/st-1' }]])(
    'streams audio for the site (%o)',
    async (headers) => {
      openStationStreamMock.mockResolvedValue({
        kind: 'stream',
        upstream: Readable.from([Buffer.from('audio')]),
        contentType: 'audio/mpeg',
      })
      const res = await handleGetStreamRequest(makeRequest(headers as Record<string, string>))
      expect(res.status).toBe(200)
      expect(res.headers.get('content-type')).toBe('audio/mpeg')
      expect(res.headers.get('access-control-allow-origin')).toBe('https://antenna.show')
      expect(await res.text()).toBe('audio')
    },
  )

  it('identifies visitors by the address our reverse proxy added', async () => {
    openStationStreamMock.mockResolvedValue({ kind: 'unavailable' })
    await handleGetStreamRequest(
      makeRequest({ ...fromSite, 'x-forwarded-for': '1.1.1.1, 203.0.113.9' }),
    )
    expect(openStationStreamMock.mock.lastCall?.[1]).toBe('203.0.113.9')
  })

  it.each([
    ['not_found', 404],
    ['ip_limit', 429],
    ['server_limit', 503],
    ['unavailable', 502],
  ])('maps %s to %i', async (kind, status) => {
    openStationStreamMock.mockResolvedValue({ kind })
    expect((await handleGetStreamRequest(makeRequest(fromSite))).status).toBe(status)
  })

  it('redirects stations that already use HTTPS', async () => {
    openStationStreamMock.mockResolvedValue({ kind: 'redirect', location: 'https://a.example/' })
    const res = await handleGetStreamRequest(makeRequest(fromSite))
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('https://a.example/')
  })
})
