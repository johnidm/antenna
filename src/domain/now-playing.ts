export type NowPlaying = {
  raw: string
  title: string
  artist: string | null
}

export type StreamInfo = {
  codec: string | null
  bitrateKbps: number | null
  sampleRateHz: number | null
  channels: number | null
  genre: string | null
  description: string | null
  icyName: string | null
}

export type NowPlayingResponse = {
  stationId: string
  supported: boolean
  nowPlaying: NowPlaying | null
  streamInfo?: StreamInfo | null
  /** True when `supported: false` is from a transient probe failure (network error, timeout)
   *  rather than the stream genuinely lacking ICY support — callers should keep retrying. */
  transient: boolean
}

const STREAM_TITLE_TERMINATED_RE = /StreamTitle='([\s\S]*?)';/i
const STREAM_TITLE_TRAILING_RE = /StreamTitle='([\s\S]*?)'\s*$/i
const URL_ONLY_RE = /^https?:\/\/\S+$/i
const IGNORED_PLACEHOLDERS = new Set(['-', '--', '---', 'unknown', 'null', 'n/a', 'none', 'live'])
const IGNORED_STREAM_TEXT_PLACEHOLDERS = new Set([
  '-',
  '--',
  '---',
  'unknown',
  'null',
  'n/a',
  'none',
  'unspecified',
  'unspecified description',
  'unspecified name',
  'no description',
  'no name',
])
const ARTIST_TITLE_SEPARATORS = [' - ', ' – ', ' — '] as const
const MAX_FIELD_LENGTH = 200
const MAX_STREAM_TEXT_LENGTH = 160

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

  let separatorIndex = -1
  let separatorLength = 0
  for (const sep of ARTIST_TITLE_SEPARATORS) {
    const idx = cleaned.indexOf(sep)
    if (idx > 0 && (separatorIndex === -1 || idx < separatorIndex)) {
      separatorIndex = idx
      separatorLength = sep.length
    }
  }

  if (separatorIndex > 0) {
    const artist = cleaned.slice(0, separatorIndex).trim()
    const title = cleaned.slice(separatorIndex + separatorLength).trim()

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

function parseCodecFromContentType(rawContentType: string | null): string | null {
  if (!rawContentType) return null
  const mime = rawContentType.split(';')[0]?.trim().toLowerCase() ?? ''
  if (!mime) return null
  if (mime === 'audio/mpeg' || mime === 'audio/mp3' || mime === 'audio/x-mpeg') return 'MP3'
  if (mime === 'audio/aacp') return 'AAC+'
  if (mime === 'audio/aac' || mime === 'audio/x-aac' || mime === 'audio/mp4') return 'AAC'
  if (mime === 'audio/opus') return 'OPUS'
  if (mime === 'audio/ogg' || mime === 'application/ogg') return 'OGG'
  if (mime === 'audio/flac' || mime === 'audio/x-flac') return 'FLAC'
  if (mime === 'audio/wav' || mime === 'audio/x-wav' || mime === 'audio/wave') return 'WAV'
  return null
}

function parseBoundedInt(raw: string | null | undefined, min: number, max: number): number | null {
  if (!raw) return null
  // Handle duplicate comma-merged HTTP headers such as "192, 192"
  const firstToken = raw.split(',')[0]?.trim() ?? ''
  const match = /^\d+/.exec(firstToken)
  if (!match) return null
  const value = Number.parseInt(match[0], 10)
  if (!Number.isSafeInteger(value) || value < min || value > max) return null
  return value
}

function parseIceAudioInfo(raw: string | null): {
  bitrateKbps: number | null
  sampleRateHz: number | null
  channels: number | null
} {
  let bitrateKbps: number | null = null
  let sampleRateHz: number | null = null
  let channels: number | null = null

  if (!raw) {
    return { bitrateKbps, sampleRateHz, channels }
  }

  for (const part of raw.split(/[;,]/)) {
    const eqIdx = part.indexOf('=')
    if (eqIdx <= 0) continue
    const key = part.slice(0, eqIdx).trim().toLowerCase()
    const val = part.slice(eqIdx + 1).trim()

    if (key === 'bitrate' || key === 'ice-bitrate') {
      bitrateKbps ??= parseBoundedInt(val, 8, 2000)
    } else if (key === 'samplerate' || key === 'ice-samplerate') {
      sampleRateHz ??= parseBoundedInt(val, 8000, 192000)
    } else if (key === 'channels' || key === 'ice-channels') {
      channels ??= parseBoundedInt(val, 1, 8)
    }
  }

  return { bitrateKbps, sampleRateHz, channels }
}

function sanitizeStreamHeaderText(raw: string | null): string | null {
  if (!raw) return null
  const cleaned = cleanText(raw).slice(0, MAX_STREAM_TEXT_LENGTH).trim()
  if (!cleaned) return null
  if (IGNORED_STREAM_TEXT_PLACEHOLDERS.has(cleaned.toLowerCase())) return null
  if (/^[\s\-–—_•·|/]+$/.test(cleaned)) return null
  if (URL_ONLY_RE.test(cleaned)) return null
  return cleaned
}

/**
 * Extracts technical and editorial broadcast details from Icecast/Shoutcast HTTP headers.
 * Returns null if no meaningful stream telemetry is present.
 */
export function parseStreamInfoFromHeaders(
  getHeader: (name: string) => string | null,
): StreamInfo | null {
  const codec = parseCodecFromContentType(getHeader('content-type'))
  const iceInfo = parseIceAudioInfo(getHeader('ice-audio-info'))
  const bitrateKbps = parseBoundedInt(getHeader('icy-br'), 8, 2000) ?? iceInfo.bitrateKbps
  const sampleRateHz = parseBoundedInt(getHeader('icy-sr'), 8000, 192000) ?? iceInfo.sampleRateHz
  const channels = parseBoundedInt(getHeader('icy-channels'), 1, 8) ?? iceInfo.channels
  const genre = sanitizeStreamHeaderText(getHeader('icy-genre'))
  const description = sanitizeStreamHeaderText(getHeader('icy-description'))
  const icyName = sanitizeStreamHeaderText(getHeader('icy-name'))

  if (
    codec === null &&
    bitrateKbps === null &&
    sampleRateHz === null &&
    channels === null &&
    genre === null &&
    description === null &&
    icyName === null
  ) {
    return null
  }

  return {
    codec,
    bitrateKbps,
    sampleRateHz,
    channels,
    genre,
    description,
    icyName,
  }
}

export function formatStreamSummary(info: StreamInfo | null | undefined): string | null {
  if (!info) return null
  const parts: string[] = []
  if (info.codec) parts.push(info.codec)
  if (info.bitrateKbps) parts.push(`${info.bitrateKbps} kbps`)
  return parts.length > 0 ? parts.join(' · ') : null
}

export function formatSampleRate(hz: number): string {
  const khz = hz / 1000
  return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(1)} kHz`
}

export function formatChannels(channels: number): string {
  if (channels === 1) return 'Mono'
  if (channels === 2) return 'Stereo'
  return `${channels}ch`
}
