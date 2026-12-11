import http from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterEach, describe, expect, it } from 'vitest'
import { isPublicAddress, openUpstream } from '@/server/upstream-stream.server'

const servers: http.Server[] = []

async function serve(listener: http.RequestListener): Promise<string> {
  const server = http.createServer(listener)
  servers.push(server)
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`
}

const loopback = { isAllowedAddress: () => true, resolveUrl: (url: string) => new URL(url) }

afterEach(() => {
  for (const server of servers.splice(0)) {
    server.closeAllConnections()
    server.close()
  }
})

describe('isPublicAddress', () => {
  it.each(['8.8.8.8', '2606:4700::1111'])('allows %s', (address) => {
    expect(isPublicAddress(address)).toBe(true)
  })

  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '255.255.255.255',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
    '2002:7f00:1::',
    'not-an-ip',
  ])('blocks %s', (address) => {
    expect(isPublicAddress(address)).toBe(false)
  })
})

describe('openUpstream', () => {
  const signal = new AbortController().signal

  it('follows redirects to the stream', async () => {
    const base = await serve((req, res) => {
      if (req.url === '/start') res.writeHead(302, { location: '/live' }).end()
      else res.writeHead(200, { 'content-type': 'audio/mpeg' }).end('audio')
    })

    const response = await openUpstream(`${base}/start`, { signal, ...loopback })
    expect(response.statusCode).toBe(200)
    expect(response.headers['content-type']).toBe('audio/mpeg')
    response.resume()
  })

  it('refuses a hostname that resolves to a private address', async () => {
    await expect(
      openUpstream('http://localhost:1/', { signal, resolveUrl: (url) => new URL(url) }),
    ).rejects.toThrow('non-public address')
  })

  it('refuses a redirect to a private address', async () => {
    const base = await serve((_req, res) => {
      res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data' }).end()
    })

    await expect(
      openUpstream(base, {
        signal,
        resolveUrl: (url) => new URL(url),
        isAllowedAddress: (address) => address === '127.0.0.1' || isPublicAddress(address),
      }),
    ).rejects.toThrow('non-public address')
  })

  it('gives up on redirect loops', async () => {
    const base = await serve((_req, res) => res.writeHead(302, { location: '/' }).end())
    await expect(openUpstream(base, { signal, ...loopback })).rejects.toThrow('Too many')
  })

  it('times out when the station never answers', async () => {
    const base = await serve(() => {})
    await expect(openUpstream(base, { signal, ...loopback, connectTimeoutMs: 50 })).rejects.toThrow(
      'timed out',
    )
  })

  it('closes a station that goes silent', async () => {
    const base = await serve((_req, res) => {
      res.writeHead(200, { 'content-type': 'audio/mpeg' }).write('audio')
    })
    const response = await openUpstream(base, { signal, ...loopback, idleTimeoutMs: 50 })
    response.on('error', () => {})
    response.resume()
    await new Promise((resolve) => response.once('close', resolve))
    expect(response.destroyed).toBe(true)
  })
})
