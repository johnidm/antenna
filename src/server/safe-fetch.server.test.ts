import { Readable } from 'node:stream'
import { gzipSync } from 'node:zlib'
import { describe, expect, it, vi } from 'vitest'
import { isPrivateAddress } from '@/server/public-address.server'
import { createPublicLookup, type RequestHop, safeFetch } from '@/server/safe-fetch.server'

function respond(statusCode: number, headers: Record<string, string>, body: string | Buffer = '') {
  return Object.assign(Readable.from([Buffer.from(body)]), { statusCode, headers })
}

describe('isPrivateAddress', () => {
  it('blocks private, loopback and mapped addresses', () => {
    for (const host of [
      '127.0.0.1',
      '10.1.2.3',
      '169.254.169.254',
      '192.168.0.1',
      '0.0.0.0',
      '::1',
      '[::1]',
      '::ffff:127.0.0.1',
      '[::ffff:7f00:1]',
      'fd00::1',
      'fe80::1',
    ]) {
      expect(isPrivateAddress(host), host).toBe(true)
    }
  })

  it('allows public addresses and leaves hostnames to the lookup', () => {
    for (const host of ['8.8.8.8', '2606:4700:4700::1111', '::ffff:8.8.8.8', 'example.com']) {
      expect(isPrivateAddress(host), host).toBe(false)
    }
  })
})

describe('createPublicLookup', () => {
  const run = (addresses: string[], all = false) => {
    const lookup = createPublicLookup((_host, _options, callback) =>
      callback(
        null,
        addresses.map((address) => ({ address, family: 4 })),
      ),
    )
    const callback = vi.fn()
    lookup('station.example', { all }, callback)
    return callback.mock.calls[0]
  }

  it('returns public addresses in either callback form', () => {
    expect(run(['93.184.216.34'])).toEqual([null, '93.184.216.34', 4])
    expect(run(['93.184.216.34'], true)).toEqual([null, [{ address: '93.184.216.34', family: 4 }]])
  })

  it('fails when any resolved address is private', () => {
    expect(run(['93.184.216.34', '127.0.0.1'])[0]).toBeInstanceOf(Error)
    expect(run([])[0]).toBeInstanceOf(Error)
  })
})

describe('safeFetch', () => {
  it('refuses private URLs without sending a request', async () => {
    const request = vi.fn()
    for (const url of ['http://127.0.0.1/', 'http://[::ffff:127.0.0.1]/', 'ftp://a.example/']) {
      expect(await safeFetch(url, { request })).toBeNull()
    }
    expect(request).not.toHaveBeenCalled()
  })

  it('does not follow a redirect to a private address', async () => {
    const request = vi.fn<RequestHop>(async () =>
      respond(302, { location: 'http://169.254.169.254/latest' }),
    )
    expect(await safeFetch('https://a.example/', { request })).toBeNull()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('follows a public redirect, decompresses and caps the body', async () => {
    const request: RequestHop = async (url) =>
      url.pathname === '/'
        ? respond(301, { location: '/next' })
        : respond(
            200,
            { 'content-type': 'text/html', 'content-encoding': 'gzip' },
            gzipSync('x'.repeat(5000)),
          )
    const result = await safeFetch('https://a.example/', { request, maxBytes: 100 })
    expect(result?.url).toBe('https://a.example/next')
    expect(result?.body).toBe('x'.repeat(100))
  })

  it('does not read the body of a live audio stream', async () => {
    const request: RequestHop = async () => respond(200, { 'content-type': 'audio/mpeg' }, 'abc')
    expect(await safeFetch('https://a.example/live', { request })).toMatchObject({
      isAudio: true,
      body: '',
    })
  })

  it('returns null for errors', async () => {
    const request: RequestHop = async () => respond(404, {})
    expect(await safeFetch('https://a.example/', { request })).toBeNull()
  })
})
