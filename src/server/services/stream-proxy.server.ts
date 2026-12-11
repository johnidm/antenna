import type { IncomingMessage } from 'node:http'
import { getStationById } from '@/server/repositories/stations.server'
import { openUpstream } from '@/server/upstream-stream.server'

const DEFAULT_MAX_STREAMS = 100
const DEFAULT_MAX_STREAMS_PER_IP = 3
const MAX_STREAM_DURATION_MS = 6 * 60 * 60 * 1000

export type StreamProxyResult =
  | { kind: 'stream'; upstream: IncomingMessage; contentType: string }
  | { kind: 'redirect'; location: string }
  | { kind: 'not_found' }
  | { kind: 'ip_limit' }
  | { kind: 'server_limit' }
  | { kind: 'unavailable' }

let totalStreams = 0
const streamsByIp = new Map<string, number>()

function readLimit(raw: string | undefined, fallback: number): number {
  const value = Number(raw)
  return Number.isSafeInteger(value) && value > 0 ? value : fallback
}

function acquireSlot(ip: string): (() => void) | 'ip_limit' | 'server_limit' {
  const forIp = streamsByIp.get(ip) ?? 0
  if (forIp >= readLimit(process.env.STREAM_PROXY_MAX_PER_IP, DEFAULT_MAX_STREAMS_PER_IP)) {
    return 'ip_limit'
  }
  if (totalStreams >= readLimit(process.env.STREAM_PROXY_MAX_STREAMS, DEFAULT_MAX_STREAMS)) {
    return 'server_limit'
  }

  totalStreams += 1
  streamsByIp.set(ip, forIp + 1)

  let released = false
  return () => {
    if (released) return
    released = true
    totalStreams -= 1
    const remaining = (streamsByIp.get(ip) ?? 1) - 1
    if (remaining > 0) streamsByIp.set(ip, remaining)
    else streamsByIp.delete(ip)
  }
}

export function getActiveStreamCount(): number {
  return totalStreams
}

/** Accepts continuous audio only; playlists (HLS, PLS, M3U) point at URLs the proxy does not cover. */
export function isProxyableContentType(contentType: string): boolean {
  const type = contentType.split(';')[0].trim().toLowerCase()
  if (type.includes('mpegurl') || type.includes('scpls')) return false
  return type.startsWith('audio/') || type === 'application/ogg'
}

export async function openStationStream(
  stationId: string,
  ip: string,
  clientSignal: AbortSignal,
): Promise<StreamProxyResult> {
  const station = await getStationById(stationId)
  if (!station?.streamUrl) return { kind: 'not_found' }
  // Saved favorites can still ask for a station the catalog has since moved to HTTPS.
  if (/^https:/i.test(station.streamUrl)) {
    return { kind: 'redirect', location: station.streamUrl }
  }

  const slot = acquireSlot(ip)
  if (typeof slot === 'string') return { kind: slot }

  const signal = AbortSignal.any([clientSignal, AbortSignal.timeout(MAX_STREAM_DURATION_MS)])
  try {
    const upstream = await openUpstream(station.streamUrl, { signal })
    upstream.once('close', slot)
    upstream.on('error', () => {})

    const contentType = upstream.headers['content-type'] ?? ''
    if (upstream.statusCode !== 200 || !isProxyableContentType(contentType) || signal.aborted) {
      upstream.destroy()
      slot()
      return { kind: 'unavailable' }
    }
    return { kind: 'stream', upstream, contentType }
  } catch {
    slot()
    return { kind: 'unavailable' }
  }
}
