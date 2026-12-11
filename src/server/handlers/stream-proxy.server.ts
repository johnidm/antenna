import { Readable } from 'node:stream'
import { SITE_URL } from '@/config/meta'
import { isValidStationId } from '@/domain/pagination'
import { openStationStream } from '@/server/services/stream-proxy.server'

function getAllowedOrigins(): string[] {
  return (process.env.STREAM_PROXY_ALLOWED_ORIGINS ?? SITE_URL)
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean)
}

/** `<audio crossorigin>` sends Origin; the plain `<audio>` fallback only sends Referer. */
function getCallerOrigin(headers: Headers): string | null {
  const raw = headers.get('origin') ?? headers.get('referer')
  if (!raw) return null
  try {
    return new URL(raw).origin
  } catch {
    return null
  }
}

/** The last entry is the one our own reverse proxy added; earlier ones can be forged. */
function getClientIp(headers: Headers): string {
  return headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown'
}

export async function handleGetStreamRequest(request: Request): Promise<Response> {
  const fail = (status: number, error: string, headers: Record<string, string> = {}) =>
    Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store', ...headers } })

  if (process.env.STREAM_PROXY_ENABLED !== 'true') return fail(404, 'Not found')

  const origin = getCallerOrigin(request.headers)
  if (!origin || !getAllowedOrigins().includes(origin)) return fail(403, 'Origin not allowed')
  const cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' }

  const stationId = new URL(request.url).searchParams.get('stationId')
  if (!isValidStationId(stationId)) return fail(400, 'Invalid stationId', cors)

  try {
    const result = await openStationStream(stationId, getClientIp(request.headers), request.signal)

    switch (result.kind) {
      case 'stream':
        return new Response(Readable.toWeb(result.upstream) as ReadableStream<Uint8Array>, {
          headers: {
            ...cors,
            'Content-Type': result.contentType,
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      case 'redirect':
        return new Response(null, {
          status: 302,
          headers: { ...cors, Location: result.location, 'Cache-Control': 'no-store' },
        })
      case 'not_found':
        return fail(404, 'Station not found', cors)
      case 'ip_limit':
        return fail(429, 'Too many streams', cors)
      case 'server_limit':
        return fail(503, 'Stream proxy is full', cors)
      default:
        return fail(502, 'Stream unavailable', cors)
    }
  } catch (error) {
    console.error('[GET /api/radio/stream] Failed to proxy stream:', error)
    return fail(500, 'Internal server error', cors)
  }
}
