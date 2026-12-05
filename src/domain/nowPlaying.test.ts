import { describe, expect, it } from 'vitest'
import { extractStreamTitle, formatNowPlaying, parseNowPlaying } from '@/domain/nowPlaying'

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
