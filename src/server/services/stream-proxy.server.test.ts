import type { IncomingMessage } from 'node:http'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { getStationByIdMock, openUpstreamMock } = vi.hoisted(() => ({
  getStationByIdMock: vi.fn(),
  openUpstreamMock: vi.fn(),
}))

vi.mock('@/server/repositories/stations.server', () => ({ getStationById: getStationByIdMock }))
vi.mock('@/server/upstream-stream.server', () => ({ openUpstream: openUpstreamMock }))

import {
  getActiveStreamCount,
  isProxyableContentType,
  openStationStream,
} from '@/server/services/stream-proxy.server'

const signal = new AbortController().signal
const opened: PassThrough[] = []

function fakeUpstream(contentType = 'audio/mpeg', statusCode = 200): IncomingMessage {
  const stream = new PassThrough()
  opened.push(stream)
  return Object.assign(stream, {
    statusCode,
    headers: { 'content-type': contentType },
  }) as unknown as IncomingMessage
}

beforeEach(() => {
  getStationByIdMock.mockResolvedValue({ streamUrl: 'http://a.example/live' })
  openUpstreamMock.mockImplementation(async () => fakeUpstream())
})

afterEach(async () => {
  for (const stream of opened.splice(0)) stream.destroy()
  await new Promise(setImmediate)
  vi.unstubAllEnvs()
  expect(getActiveStreamCount()).toBe(0)
})

describe('openStationStream', () => {
  it('opens the catalog URL and frees the slot when the stream closes', async () => {
    const result = await openStationStream('st-1', 'ip', signal)
    expect(result).toMatchObject({ kind: 'stream', contentType: 'audio/mpeg' })
    expect(openUpstreamMock.mock.lastCall?.[0]).toBe('http://a.example/live')
    expect(getActiveStreamCount()).toBe(1)
  })

  it('limits streams per IP without affecting other listeners', async () => {
    vi.stubEnv('STREAM_PROXY_MAX_PER_IP', '1')
    await openStationStream('st-1', 'ip-a', signal)
    expect(await openStationStream('st-1', 'ip-a', signal)).toEqual({ kind: 'ip_limit' })
    expect(await openStationStream('st-1', 'ip-b', signal)).toMatchObject({ kind: 'stream' })
  })

  it('limits streams in total', async () => {
    vi.stubEnv('STREAM_PROXY_MAX_STREAMS', '1')
    await openStationStream('st-1', 'ip-a', signal)
    expect(await openStationStream('st-1', 'ip-b', signal)).toEqual({ kind: 'server_limit' })
  })

  it('redirects HTTPS stations instead of proxying them', async () => {
    getStationByIdMock.mockResolvedValue({ streamUrl: 'https://a.example/live' })
    expect(await openStationStream('st-1', 'ip', signal)).toEqual({
      kind: 'redirect',
      location: 'https://a.example/live',
    })
  })

  it('reports unknown stations', async () => {
    getStationByIdMock.mockResolvedValue(null)
    expect(await openStationStream('st-1', 'ip', signal)).toEqual({ kind: 'not_found' })
  })

  it.each([
    ['a failed connection', async () => Promise.reject(new Error('refused'))],
    ['an HTML page', async () => fakeUpstream('text/html')],
    ['an error status', async () => fakeUpstream('audio/mpeg', 404)],
  ])('reports %s as unavailable and frees the slot', async (_label, open) => {
    openUpstreamMock.mockImplementation(open)
    expect(await openStationStream('st-1', 'ip', signal)).toEqual({ kind: 'unavailable' })
    expect(getActiveStreamCount()).toBe(0)
  })
})

describe('isProxyableContentType', () => {
  it.each(['audio/mpeg', 'audio/aacp; charset=utf-8', 'application/ogg'])('accepts %s', (type) => {
    expect(isProxyableContentType(type)).toBe(true)
  })

  it.each(['', 'text/html', 'audio/x-mpegurl', 'application/vnd.apple.mpegurl', 'audio/x-scpls'])(
    'rejects "%s"',
    (type) => {
      expect(isProxyableContentType(type)).toBe(false)
    },
  )
})
