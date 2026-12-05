export type NowPlaying = {
  raw: string
  title: string
  artist: string | null
}

export type NowPlayingResponse = {
  stationId: string
  supported: boolean
  nowPlaying: NowPlaying | null
  /** True when `supported: false` is from a transient probe failure (network error, timeout)
   *  rather than the stream genuinely lacking ICY support — callers should keep retrying. */
  transient: boolean
}

const STREAM_TITLE_TERMINATED_RE = /StreamTitle='([\s\S]*?)';/i
const STREAM_TITLE_TRAILING_RE = /StreamTitle='([\s\S]*?)'\s*$/i
const URL_ONLY_RE = /^https?:\/\/\S+$/i
const IGNORED_PLACEHOLDERS = new Set(['-', '--', '---', 'unknown', 'null', 'n/a', 'none', 'live'])
const MAX_FIELD_LENGTH = 200

function cleanText(raw: string): string {
  // Strip NUL bytes and ASCII control characters, then collapse whitespace.
  let cleaned = ''
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i)
    if (code < 0x20 || code === 0x7f) {
      cleaned += ' '
    } else {
      cleaned += raw[i]
    }
  }
  return cleaned.replace(/\s+/g, ' ').trim()
}

function normalizeForComparison(value: string): string {
  return value.toLowerCase().replace(/\s+/g, ' ').trim()
}

/**
 * Extracts the raw `StreamTitle` value from an ICY metadata block.
 * Supports embedded single quotes (e.g. `Don't Stop Me Now`) by matching up to `';`.
 */
export function extractStreamTitle(metadataBlock: string): string | null {
  if (!metadataBlock) return null

  const withoutPadding = metadataBlock.replaceAll('\0', '')
  const match =
    STREAM_TITLE_TERMINATED_RE.exec(withoutPadding) ?? STREAM_TITLE_TRAILING_RE.exec(withoutPadding)

  if (!match) return null

  const cleaned = cleanText(match[1] ?? '')
  return cleaned || null
}

/**
 * Parses a raw ICY `StreamTitle` into structured `{ raw, title, artist }`,
 * filtering out empty placeholders, pure URLs, or text identical to the station name.
 */
export function parseNowPlaying(
  rawStreamTitle: string | null | undefined,
  stationName?: string | null,
): NowPlaying | null {
  if (!rawStreamTitle) return null

  const cleaned = cleanText(rawStreamTitle).slice(0, MAX_FIELD_LENGTH).trim()
  if (!cleaned) return null

  const lower = cleaned.toLowerCase()
  if (IGNORED_PLACEHOLDERS.has(lower)) return null
  if (/^[\s\-–—_•·|/]+$/.test(cleaned)) return null
  if (URL_ONLY_RE.test(cleaned)) return null

  if (stationName && normalizeForComparison(cleaned) === normalizeForComparison(stationName)) {
    return null
  }

  const separatorIndex = cleaned.indexOf(' - ')
  if (separatorIndex > 0) {
    const artist = cleaned.slice(0, separatorIndex).trim()
    const title = cleaned.slice(separatorIndex + 3).trim()

    if (
      artist &&
      title &&
      !IGNORED_PLACEHOLDERS.has(artist.toLowerCase()) &&
      !IGNORED_PLACEHOLDERS.has(title.toLowerCase())
    ) {
      return {
        raw: cleaned,
        artist,
        title,
      }
    }
  }

  return {
    raw: cleaned,
    title: cleaned,
    artist: null,
  }
}

export function formatNowPlaying(nowPlaying: NowPlaying): string {
  if (nowPlaying.artist) {
    return `${nowPlaying.artist} — ${nowPlaying.title}`
  }
  return nowPlaying.title
}
