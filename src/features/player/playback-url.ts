import type { Station } from '@/domain/station'
import { isMixedContentStream } from '@/features/player/stream-status-store'

// Playlists point at further HTTP URLs, which the proxy does not rewrite.
const PLAYLIST_PATTERN = /\.(m3u8?|pls|asx|xspf)(\?|$)/i

/** Routes HTTP streams through the HTTPS proxy when the page itself is HTTPS. */
export function getPlaybackUrl(
  station: Pick<Station, 'id' | 'streamUrl'>,
  proxyUrl: string | undefined = import.meta.env.VITE_STREAM_PROXY_URL,
): string | null {
  const { id, streamUrl } = station
  if (!proxyUrl || !streamUrl || !isMixedContentStream(streamUrl)) return streamUrl
  if (PLAYLIST_PATTERN.test(streamUrl)) return streamUrl
  return `${proxyUrl.replace(/\/$/, '')}/api/radio/stream?stationId=${encodeURIComponent(id)}`
}
