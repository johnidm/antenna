import {
  extractStreamTitle,
  parseStreamInfoFromHeaders,
  type StreamInfo,
} from '@/domain/now-playing'

const ICY_USER_AGENT = 'Antenna/1.0'
const DEFAULT_TIMEOUT_MS = 4500
const MAX_REDIRECTS = 3
const MAX_METAINT_BYTES = 512 * 1024
const SECOND_BLOCK_MAX_METAINT = 32 * 1024
const MAX_PLAYLIST_BYTES = 8 * 1024

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const ICY_REQUEST_HEADERS: Record<string, string> = {
  'Icy-MetaData': '1',
  'User-Agent': ICY_USER_AGENT,
  Accept: '*/*',
}
const PLAYLIST_CONTENT_TYPES = [
  'audio/x-scpls',
  'audio/mpegurl',
  'audio/x-mpegurl',
  'application/pls+xml',
]

export type IcyMetadataResult = {
  supported: boolean
  rawTitle: string | null
  streamInfo: StreamInfo | null
  /** True when `supported: false` came from a network error, abort, or timeout rather than a
   *  deterministic probe outcome — callers should retry soon instead of treating it as permanent. */
  transient: boolean
}

export type FetchIcyMetadataOptions = {
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

function isPrivateIpv4(host: string): boolean {
  const parts = host.split('.')
  if (parts.length !== 4) return false
  const octets: number[] = []
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return false
    const num = Number(part)
    if (num < 0 || num > 255) return false
    octets.push(num)
  }

  const [a, b] = octets
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a >= 224) return true
  return false
}

function isPrivateIpv6(host: string): boolean {
  const normalized = host.replace(/^\[|\]$/g, '').toLowerCase()
  if (!normalized.includes(':')) return false
  if (normalized === '::' || normalized === '::1') return true
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true
  if (
    normalized.startsWith('fe8') ||
    normalized.startsWith('fe9') ||
    normalized.startsWith('fea') ||
    normalized.startsWith('feb')
  ) {
    return true
  }
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice('::ffff:'.length)
    if (isPrivateIpv4(mapped)) return true
  }
  return false
}

export function isSafePublicStreamUrl(rawUrl: string): URL | null {
  let parsed: URL
  try {
    parsed = new URL(rawUrl.trim())
  } catch {
    return null
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }

  const hostname = parsed.hostname.toLowerCase()
  if (!hostname) return null
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return null
  }

  if (isPrivateIpv4(hostname) || isPrivateIpv6(hostname)) {
    return null
  }

  return parsed
}

function parseMetaInt(rawHeader: string | null): number | null {
  if (!rawHeader) return null
  const trimmed = rawHeader.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const value = Number.parseInt(trimmed, 10)
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_METAINT_BYTES) {
    return null
  }
  return value
}

function decodeMetadataBytes(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('iso-8859-1').decode(bytes)
  }
}

function isPlaylistResponse(contentType: string, pathname: string): boolean {
  const lowerCt = contentType.toLowerCase()
  const lowerPath = pathname.toLowerCase()
  if (lowerPath.endsWith('.m3u8') || lowerCt.includes('vnd.apple.mpegurl')) {
    return false
  }
  if (PLAYLIST_CONTENT_TYPES.some((type) => lowerCt.includes(type))) {
    return true
  }
  return lowerPath.endsWith('.pls') || lowerPath.endsWith('.m3u')
}

function extractFirstPlaylistUrl(text: string): string | null {
  if (text.includes('#EXT-X-')) {
    return null
  }

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue

    const plsMatch = /^File\d+=(https?:\/\/\S+)$/i.exec(line)
    if (plsMatch?.[1]) {
      return plsMatch[1]
    }

    if (/^https?:\/\/\S+$/i.test(line)) {
      return line
    }
  }

  return null
}

async function readUpToBytes(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  maxBytes: number,
): Promise<Uint8Array> {
  const chunks: Uint8Array[] = []
  let total = 0

  while (total < maxBytes) {
    const { done, value } = await reader.read()
    if (done || !value) break
    const remaining = maxBytes - total
    const slice = value.byteLength > remaining ? value.subarray(0, remaining) : value
    chunks.push(slice)
    total += slice.byteLength
  }

  const combined = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    combined.set(chunk, offset)
    offset += chunk.byteLength
  }
  return combined
}

class StreamByteReader {
  private buffer: Uint8Array = new Uint8Array(0)
  private offset = 0

  constructor(private readonly reader: ReadableStreamDefaultReader<Uint8Array>) {}

  async skip(count: number): Promise<boolean> {
    let remaining = count
    while (remaining > 0) {
      const available = this.buffer.byteLength - this.offset
      if (available > 0) {
        const take = Math.min(available, remaining)
        this.offset += take
        remaining -= take
        continue
      }

      const { done, value } = await this.reader.read()
      if (done || !value) return false
      this.buffer = value
      this.offset = 0
    }
    return true
  }

  async readExact(count: number): Promise<Uint8Array | null> {
    if (count === 0) return new Uint8Array(0)
    const out = new Uint8Array(count)
    let written = 0

    while (written < count) {
      const available = this.buffer.byteLength - this.offset
      if (available > 0) {
        const take = Math.min(available, count - written)
        out.set(this.buffer.subarray(this.offset, this.offset + take), written)
        this.offset += take
        written += take
        continue
      }

      const { done, value } = await this.reader.read()
      if (done || !value) return null
      this.buffer = value
      this.offset = 0
    }

    return out
  }
}

/** GETs `initialUrl`, following up to `MAX_REDIRECTS` redirects that stay on public hosts. */
export async function fetchFollowingSafeRedirects(
  initialUrl: URL,
  signal: AbortSignal,
  fetchImpl: typeof fetch,
  headers: Record<string, string> = ICY_REQUEST_HEADERS,
): Promise<{ response: Response; finalUrl: URL } | null> {
  let currentUrl = initialUrl

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetchImpl(currentUrl.href, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal,
    })

    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location')
      await response.body?.cancel().catch(() => {})
      if (!location || hop === MAX_REDIRECTS) {
        return null
      }

      let nextUrl: URL
      try {
        nextUrl = new URL(location, currentUrl)
      } catch {
        return null
      }

      const safeNext = isSafePublicStreamUrl(nextUrl.href)
      if (!safeNext) {
        return null
      }

      currentUrl = safeNext
      continue
    }

    return { response, finalUrl: currentUrl }
  }

  return null
}

async function probeStreamForIcy(
  initialUrl: URL,
  signal: AbortSignal,
  fetchImpl: typeof fetch,
  allowPlaylistResolve: boolean,
): Promise<IcyMetadataResult> {
  const fetched = await fetchFollowingSafeRedirects(initialUrl, signal, fetchImpl)
  if (!fetched) {
    return { supported: false, rawTitle: null, streamInfo: null, transient: false }
  }

  const { response, finalUrl } = fetched
  if (!response.ok || !response.body) {
    await response.body?.cancel().catch(() => {})
    return { supported: false, rawTitle: null, streamInfo: null, transient: false }
  }

  const contentType = response.headers.get('content-type') ?? ''
  if (allowPlaylistResolve && isPlaylistResponse(contentType, finalUrl.pathname)) {
    const reader = response.body.getReader()
    try {
      const bytes = await readUpToBytes(reader, MAX_PLAYLIST_BYTES)
      const playlistText = new TextDecoder('utf-8').decode(bytes)
      const resolvedUrlStr = extractFirstPlaylistUrl(playlistText)
      if (!resolvedUrlStr) {
        return { supported: false, rawTitle: null, streamInfo: null, transient: false }
      }
      const safeResolved = isSafePublicStreamUrl(resolvedUrlStr)
      if (!safeResolved) {
        return { supported: false, rawTitle: null, streamInfo: null, transient: false }
      }
      return probeStreamForIcy(safeResolved, signal, fetchImpl, false)
    } finally {
      await reader.cancel().catch(() => {})
    }
  }

  const streamInfo = parseStreamInfoFromHeaders((name) => response.headers.get(name))

  const metaInt = parseMetaInt(response.headers.get('icy-metaint'))
  if (metaInt === null) {
    await response.body.cancel().catch(() => {})
    return { supported: false, rawTitle: null, streamInfo, transient: false }
  }

  const reader = response.body.getReader()
  const byteReader = new StreamByteReader(reader)
  const maxBlocks = metaInt <= SECOND_BLOCK_MAX_METAINT ? 2 : 1

  try {
    for (let block = 0; block < maxBlocks; block++) {
      const skipped = await byteReader.skip(metaInt)
      if (!skipped) break

      const lengthBytes = await byteReader.readExact(1)
      if (!lengthBytes) break

      const metaLength = lengthBytes[0] * 16
      if (metaLength === 0) {
        continue
      }

      const metaBytes = await byteReader.readExact(metaLength)
      if (!metaBytes) break

      const decoded = decodeMetadataBytes(metaBytes)
      const rawTitle = extractStreamTitle(decoded)
      if (rawTitle) {
        return { supported: true, rawTitle, streamInfo, transient: false }
      }
    }

    return { supported: true, rawTitle: null, streamInfo, transient: false }
  } finally {
    await reader.cancel().catch(() => {})
  }
}

export async function fetchIcyMetadata(
  streamUrl: string,
  options: FetchIcyMetadataOptions = {},
): Promise<IcyMetadataResult> {
  const safeUrl = isSafePublicStreamUrl(streamUrl)
  if (!safeUrl) {
    return { supported: false, rawTitle: null, streamInfo: null, transient: false }
  }

  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const fetchImpl = options.fetchImpl ?? fetch
  const controller = new AbortController()
  const timer = setTimeout(() => {
    controller.abort(new DOMException('ICY metadata timeout', 'TimeoutError'))
  }, timeoutMs)

  try {
    return await probeStreamForIcy(safeUrl, controller.signal, fetchImpl, true)
  } catch {
    // Network error, abort, or timeout — not a signal that the stream lacks ICY support.
    return { supported: false, rawTitle: null, streamInfo: null, transient: true }
  } finally {
    clearTimeout(timer)
    controller.abort()
  }
}
