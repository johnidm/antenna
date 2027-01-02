import { describe, expect, it, vi } from 'vitest'
import { probeLogoUrl, probeStreamUrl } from '@/server/url-probe.server'

type FetchArgs = Parameters<typeof fetch>

function respond(status: number, headers: Record<string, string> = {}) {
  const cancel = vi.fn(async () => {})
  const body = new ReadableStream({ cancel })
  return { response: new Response(body, { status, headers }), cancel }
}

function fetchReturning(status: number, headers: Record<string, string> = {}) {
  const { response, cancel } = respond(status, headers)
  const fetchImpl = vi.fn(async (..._args: FetchArgs) => response)
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls: fetchImpl.mock.calls, cancel }
}

describe('url probe', () => {
  it('accepts image logos and audio streams, ignoring media type parameters', async () => {
    const logo = fetchReturning(200, { 'content-type': 'image/png' })
    await expect(probeLogoUrl('https://example.com/a.png', logo)).resolves.toBe(true)
    expect(logo.cancel).toHaveBeenCalled()
    expect(new Headers(logo.calls[0][1]?.headers).has('icy-metadata')).toBe(false)

    const stream = fetchReturning(200, { 'content-type': 'Audio/MPEG; charset=binary' })
    await expect(probeStreamUrl('https://stream.example.com/live', stream)).resolves.toBe(true)

    const ogg = fetchReturning(200, { 'content-type': 'application/ogg' })
    await expect(probeStreamUrl('https://stream.example.com/live', ogg)).resolves.toBe(true)
  })

  it.each([
    ['logo served as html', probeLogoUrl, 200, 'text/html'],
    ['logo without content type', probeLogoUrl, 200, ''],
    ['missing logo', probeLogoUrl, 404, 'image/png'],
    ['stream served as html', probeStreamUrl, 200, 'text/html'],
    ['m3u playlist stream', probeStreamUrl, 200, 'audio/x-mpegurl'],
    ['pls playlist stream', probeStreamUrl, 200, 'audio/x-scpls'],
    ['image as stream', probeStreamUrl, 200, 'image/png'],
    ['failing stream', probeStreamUrl, 503, 'audio/mpeg'],
  ])('rejects %s', async (_name, probe, status, contentType) => {
    const headers: Record<string, string> = contentType ? { 'content-type': contentType } : {}
    const { fetchImpl } = fetchReturning(status, headers)
    await expect(probe('https://example.com/x', { fetchImpl })).resolves.toBe(false)
  })

  it('rejects missing, malformed, and private URLs without fetching', async () => {
    const { fetchImpl, calls } = fetchReturning(200, { 'content-type': 'image/png' })
    for (const url of [
      null,
      '',
      'not a url',
      'ftp://example.com/a.png',
      'http://127.0.0.1/a.png',
    ]) {
      await expect(probeLogoUrl(url, { fetchImpl })).resolves.toBe(false)
    }
    await expect(probeStreamUrl('http://localhost:8000/live', { fetchImpl })).resolves.toBe(false)
    expect(calls).toHaveLength(0)
  })

  it('follows public redirects but not redirects to private hosts', async () => {
    const toPublic = vi
      .fn()
      .mockResolvedValueOnce(respond(302, { location: 'https://cdn.example.com/a.png' }).response)
      .mockResolvedValueOnce(respond(200, { 'content-type': 'image/webp' }).response)
    await expect(
      probeLogoUrl('https://example.com/a.png', { fetchImpl: toPublic as typeof fetch }),
    ).resolves.toBe(true)

    const toPrivate = vi
      .fn()
      .mockResolvedValueOnce(respond(302, { location: 'http://192.168.0.1/live' }).response)
    await expect(
      probeStreamUrl('https://stream.example.com/live', { fetchImpl: toPrivate as typeof fetch }),
    ).resolves.toBe(false)
    expect(toPrivate).toHaveBeenCalledTimes(1)
  })

  it('returns false on network errors and timeouts', async () => {
    const failing = vi.fn().mockRejectedValue(new TypeError('fetch failed'))
    await expect(
      probeStreamUrl('https://stream.example.com/live', { fetchImpl: failing as typeof fetch }),
    ).resolves.toBe(false)

    const hanging = vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }),
    )
    await expect(
      probeStreamUrl('https://stream.example.com/live', {
        fetchImpl: hanging as unknown as typeof fetch,
        timeoutMs: 10,
      }),
    ).resolves.toBe(false)
  })
})
