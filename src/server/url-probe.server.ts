import { fetchFollowingSafeRedirects, isSafePublicStreamUrl } from '@/server/icy.server'

const DEFAULT_TIMEOUT_MS = 3000
const PROBE_HEADERS: Record<string, string> = { 'User-Agent': 'Antenna/1.0', Accept: '*/*' }
// Playlists are `audio/*` too, but they are not a playable stream by themselves.
const PLAYLIST_CONTENT_TYPES = new Set([
  'audio/x-scpls',
  'audio/mpegurl',
  'audio/x-mpegurl',
  'application/pls+xml',
])

export type ProbeOptions = {
  timeoutMs?: number
  fetchImpl?: typeof fetch
}

function toMediaType(contentType: string | null): string {
  return (contentType ?? '').split(';')[0].trim().toLowerCase()
}

function isImageMediaType(mediaType: string): boolean {
  return mediaType.startsWith('image/')
}

function isAudioStreamMediaType(mediaType: string): boolean {
  return (
    (mediaType.startsWith('audio/') || mediaType === 'application/ogg') &&
    !PLAYLIST_CONTENT_TYPES.has(mediaType)
  )
}

/**
 * GETs a public URL (safe redirects only) and reports whether it answers `2xx` with an
 * accepted media type. Only headers are read; the body is cancelled. Never throws.
 */
async function probeMediaType(
  url: string | null,
  accepts: (mediaType: string) => boolean,
  options: ProbeOptions,
): Promise<boolean> {
  const safeUrl = url ? isSafePublicStreamUrl(url) : null
  if (!safeUrl) return false

  const controller = new AbortController()
  const timer = setTimeout(() => {
    controller.abort(new DOMException('URL probe timeout', 'TimeoutError'))
  }, options.timeoutMs ?? DEFAULT_TIMEOUT_MS)

  try {
    const fetched = await fetchFollowingSafeRedirects(
      safeUrl,
      controller.signal,
      options.fetchImpl ?? fetch,
      PROBE_HEADERS,
    )
    if (!fetched) return false

    const { response } = fetched
    await response.body?.cancel().catch(() => {})
    return response.ok && accepts(toMediaType(response.headers.get('content-type')))
  } catch {
    return false
  } finally {
    clearTimeout(timer)
    controller.abort()
  }
}

export function probeLogoUrl(url: string | null, options: ProbeOptions = {}): Promise<boolean> {
  return probeMediaType(url, isImageMediaType, options)
}

export function probeStreamUrl(url: string | null, options: ProbeOptions = {}): Promise<boolean> {
  return probeMediaType(url, isAudioStreamMediaType, options)
}
