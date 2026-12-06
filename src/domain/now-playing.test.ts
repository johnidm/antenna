import { describe, expect, it } from 'vitest'
import {
  extractStreamTitle,
  formatChannels,
  formatNowPlaying,
  formatSampleRate,
  formatStreamSummary,
  parseNowPlaying,
  parseStreamInfoFromHeaders,
} from '@/domain/now-playing'

describe('extractStreamTitle', () => {
  it('extracts StreamTitle with standard terminator and NUL padding', () => {
    const block = "StreamTitle='Miles Davis - So What';StreamUrl='';\0\0\0\0"
    expect(extractStreamTitle(block)).toBe('Miles Davis - So What')
  })

  it('preserves apostrophes inside StreamTitle', () => {
    const block = "StreamTitle='Queen - Don't Stop Me Now';StreamUrl='';"
    expect(extractStreamTitle(block)).toBe("Queen - Don't Stop Me Now")
  })

  it('handles trailing StreamTitle without semicolon', () => {
    expect(extractStreamTitle("StreamTitle='Daft Punk - Around the World'")).toBe(
      'Daft Punk - Around the World',
    )
  })

  it('returns null when StreamTitle is empty or missing', () => {
    expect(extractStreamTitle("StreamTitle='';")).toBeNull()
    expect(extractStreamTitle("StreamUrl='https://example.com';")).toBeNull()
    expect(extractStreamTitle('')).toBeNull()
  })
})

describe('parseNowPlaying', () => {
  it('splits Artist - Title on the first spaced hyphen', () => {
    expect(parseNowPlaying('Caetano Veloso - Sozinho')).toEqual({
      raw: 'Caetano Veloso - Sozinho',
      artist: 'Caetano Veloso',
      title: 'Sozinho',
    })
  })

  it('keeps subsequent hyphens as part of the title', () => {
    expect(parseNowPlaying('Daft Punk - One More Time - Radio Edit')).toEqual({
      raw: 'Daft Punk - One More Time - Radio Edit',
      artist: 'Daft Punk',
      title: 'One More Time - Radio Edit',
    })
  })

  it('falls back to title-only when there is no spaced hyphen separator', () => {
    expect(parseNowPlaying('Morning Jazz Session')).toEqual({
      raw: 'Morning Jazz Session',
      artist: null,
      title: 'Morning Jazz Session',
    })
  })

  it('does not split hyphenated words without spaces', () => {
    expect(parseNowPlaying('Jay-Z')).toEqual({
      raw: 'Jay-Z',
      artist: null,
      title: 'Jay-Z',
    })
  })

  it('filters empty, placeholder, control-only, URL-only, and station-name-only values', () => {
    expect(parseNowPlaying('')).toBeNull()
    expect(parseNowPlaying('   ')).toBeNull()
    expect(parseNowPlaying('-')).toBeNull()
    expect(parseNowPlaying(' - ')).toBeNull()
    expect(parseNowPlaying('Unknown')).toBeNull()
    expect(parseNowPlaying('https://radio.example.com/live')).toBeNull()
    expect(parseNowPlaying('Nova FM', 'nova fm')).toBeNull()
  })

  it('strips control characters and collapses whitespace', () => {
    expect(parseNowPlaying('  Tom\tJobim\n -   Wave  ')).toEqual({
      raw: 'Tom Jobim - Wave',
      artist: 'Tom Jobim',
      title: 'Wave',
    })
  })

  it('splits Artist – Title and Artist — Title on en-dash and em-dash separators', () => {
    expect(parseNowPlaying('Nina Simone – Feeling Good')).toEqual({
      raw: 'Nina Simone – Feeling Good',
      artist: 'Nina Simone',
      title: 'Feeling Good',
    })
    expect(parseNowPlaying('Chet Baker — Almost Blue')).toEqual({
      raw: 'Chet Baker — Almost Blue',
      artist: 'Chet Baker',
      title: 'Almost Blue',
    })
  })
})

describe('parseStreamInfoFromHeaders & formatters', () => {
  it('parses codec, duplicate icy-br, ice-audio-info, and filters placeholder descriptions', () => {
    const headers = new Headers({
      'content-type': 'audio/mpeg',
      'icy-br': '192, 192',
      'ice-audio-info': 'ice-samplerate=48000;ice-bitrate=192;ice-channels=2',
      'icy-description': 'Unspecified description',
      'icy-genre': 'Jazz',
      'icy-name': 'Radio Jazz HQ',
    })

    const info = parseStreamInfoFromHeaders((name) => headers.get(name))
    expect(info).toEqual({
      codec: 'MP3',
      bitrateKbps: 192,
      sampleRateHz: 48000,
      channels: 2,
      genre: 'Jazz',
      description: null,
      icyName: 'Radio Jazz HQ',
    })
    expect(formatStreamSummary(info)).toBe('MP3 · 192 kbps')
    expect(formatSampleRate(44100)).toBe('44.1 kHz')
    expect(formatSampleRate(48000)).toBe('48 kHz')
    expect(formatChannels(2)).toBe('Stereo')
    expect(formatChannels(1)).toBe('Mono')
  })

  it('falls back to unprefixed ice-audio-info fields and returns null when empty', () => {
    const headers = new Headers({
      'content-type': 'audio/aacp',
      'ice-audio-info': 'channels=1;samplerate=44100;bitrate=64',
      'icy-description': 'Late night ambient broadcasts.',
    })
    expect(parseStreamInfoFromHeaders((name) => headers.get(name))).toEqual({
      codec: 'AAC+',
      bitrateKbps: 64,
      sampleRateHz: 44100,
      channels: 1,
      genre: null,
      description: 'Late night ambient broadcasts.',
      icyName: null,
    })

    expect(parseStreamInfoFromHeaders(() => null)).toBeNull()
  })
})

describe('formatNowPlaying', () => {
  it('formats artist and title with an em dash', () => {
    expect(
      formatNowPlaying({
        raw: 'Miles Davis - So What',
        artist: 'Miles Davis',
        title: 'So What',
      }),
    ).toBe('Miles Davis — So What')
  })

  it('returns title alone when artist is null', () => {
    expect(
      formatNowPlaying({
        raw: 'Evening News',
        artist: null,
        title: 'Evening News',
      }),
    ).toBe('Evening News')
  })
})
