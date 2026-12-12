import { lookup as dnsLookup, type LookupAddress } from 'node:dns'
import { request as httpRequest, type IncomingHttpHeaders } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { LookupFunction } from 'node:net'
import type { Readable } from 'node:stream'
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib'
import { isSafePublicStreamUrl } from '@/server/icy.server'
import { isPrivateAddress } from '@/server/public-address.server'

const USER_AGENT = 'Antenna/1.0'
const DEFAULT_TIMEOUT_MS = 5000
const DEFAULT_MAX_BYTES = 200 * 1024
const MAX_REDIRECTS = 3
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const PLAYLIST_TYPE = /mpegurl|scpls|pls\+xml/i

type Resolve = (
  hostname: string,
  options: { all: true },
  callback: (error: NodeJS.ErrnoException | null, addresses: LookupAddress[]) => void,
) => void

/**
 * A DNS lookup that refuses hostnames resolving to a non-public address. Passed to
 * the request itself, so the address that was checked is the one connected to.
 */
export function createPublicLookup(resolve: Resolve = dnsLookup): LookupFunction {
  return (hostname, options, callback) => {
    resolve(hostname, { all: true }, (error, addresses) => {
      if (error) return callback(error, '')
      const [first] = addresses
      if (!first || addresses.some((entry) => isPrivateAddress(entry.address))) {
        return callback(new Error(`Blocked address for ${hostname}`), '')
      }
      if (options.all) return callback(null, addresses)
      callback(null, first.address, first.family)
    })
  }
}

type HopResponse = Readable & { statusCode?: number; headers: IncomingHttpHeaders }
export type RequestHop = (url: URL, signal: AbortSignal) => Promise<HopResponse>

const publicLookup = createPublicLookup()

const requestHop: RequestHop = (url, signal) =>
  new Promise((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest
    const request = send(
      url,
      {
        lookup: publicLookup,
        signal,
        headers: { 'User-Agent': USER_AGENT, Accept: '*/*', 'Accept-Encoding': 'identity' },
      },
      resolve,
    )
    request.on('error', reject)
    request.end()
  })

export type SafeFetchResult = {
  url: string
  headers: IncomingHttpHeaders
  contentType: string
  /** True for a live audio response; its body is never read. */
  isAudio: boolean
  body: string
}

function decode(bytes: Buffer, contentType: string): string {
  const charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1] ?? 'utf-8'
  try {
    return new TextDecoder(charset).decode(bytes)
  } catch {
    return new TextDecoder().decode(bytes)
  }
}

function decompressed(response: HopResponse): Readable {
  const encoding = response.headers['content-encoding']
  const inflate =
    encoding === 'gzip'
      ? createGunzip()
      : encoding === 'br'
        ? createBrotliDecompress()
        : encoding === 'deflate'
          ? createInflate()
          : null
  if (!inflate) return response
  response.on('error', (error) => inflate.destroy(error))
  return response.pipe(inflate)
}

async function readCapped(source: Readable, maxBytes: number): Promise<Buffer> {
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of source) {
    const buffer = Buffer.from(chunk as Uint8Array)
    chunks.push(buffer)
    total += buffer.byteLength
    if (total >= maxBytes) break
  }
  return Buffer.concat(chunks).subarray(0, maxBytes)
}

/**
 * GET a user-supplied URL without reaching private hosts. Returns null when the
 * URL is refused, unreachable, slow or answers with an error.
 */
export async function safeFetch(
  rawUrl: string,
  options: { timeoutMs?: number; maxBytes?: number; request?: RequestHop } = {},
): Promise<SafeFetchResult | null> {
  const signal = AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS)
  const send = options.request ?? requestHop
  let url = isSafePublicStreamUrl(rawUrl)

  try {
    for (let hop = 0; url && hop <= MAX_REDIRECTS; hop++) {
      const response = await send(url, signal)
      try {
        const status = response.statusCode ?? 0
        if (REDIRECT_STATUSES.has(status)) {
          const location = response.headers.location
          url = location ? isSafePublicStreamUrl(new URL(location, url).href) : null
          continue
        }
        if (status < 200 || status >= 300) return null

        const contentType = response.headers['content-type'] ?? ''
        const isAudio =
          !PLAYLIST_TYPE.test(contentType) &&
          (/^(audio\/|application\/ogg)/i.test(contentType) || 'icy-name' in response.headers)
        const body = isAudio
          ? ''
          : decode(
              await readCapped(decompressed(response), options.maxBytes ?? DEFAULT_MAX_BYTES),
              contentType,
            )
        return { url: url.href, headers: response.headers, contentType, isAudio, body }
      } finally {
        response.destroy()
      }
    }
    return null
  } catch {
    return null
  }
}
