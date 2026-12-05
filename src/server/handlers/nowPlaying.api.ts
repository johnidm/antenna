import { isValidStationId } from '@/domain/pagination'
import { getStationNowPlaying } from '@/server/services/nowPlaying.service'

const PUBLIC_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
} as const

const SUCCESS_HEADERS = {
  ...PUBLIC_CORS_HEADERS,
  'Cache-Control': 'public, max-age=10, s-maxage=15',
} as const

const NO_STORE_HEADERS = {
  ...PUBLIC_CORS_HEADERS,
  'Cache-Control': 'no-store',
} as const

export async function handleGetNowPlayingRequest(url: URL): Promise<Response> {
  const stationId = url.searchParams.get('stationId')

  if (!isValidStationId(stationId)) {
    return Response.json({ error: 'Invalid stationId' }, { status: 400, headers: NO_STORE_HEADERS })
  }

  try {
    const result = await getStationNowPlaying(stationId)
    if (!result) {
      return Response.json(
        { error: 'Station not found' },
        { status: 404, headers: NO_STORE_HEADERS },
      )
    }

    return Response.json({ data: result }, { headers: SUCCESS_HEADERS })
  } catch (error) {
    console.error('[GET /api/radio/now-playing] Failed to fetch now playing metadata:', error)
    return Response.json(
      { error: 'Internal server error' },
      { status: 500, headers: NO_STORE_HEADERS },
    )
  }
}
