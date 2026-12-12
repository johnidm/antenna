import { describe, expect, it } from 'vitest'
import type { Station } from '@/domain/station'
import {
  clearPlaybackSession,
  PLAYBACK_SESSION_STORAGE_KEY,
  parsePlaybackSession,
  readPlaybackSession,
  writePlaybackSession,
} from '@/features/player/playback-session'

function makeStation(streamUrl: string | null = 'https://stream.example.com/a'): Station {
  return {
    id: 'st-1',
    name: 'Alpha',
    slug: 'alpha',
    country: 'Brazil',
    countryCode: 'BR',
    language: 'portuguese',
    streamUrl,
    homepageUrl: null,
    logoUrl: null,
    tags: ['rock'],
  }
}

function memoryStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => {
      data.set(key, value)
    },
    removeItem: (key: string) => {
      data.delete(key)
    },
  }
}

const throwingStorage = {
  getItem: () => {
    throw new Error('denied')
  },
  setItem: () => {
    throw new Error('denied')
  },
  removeItem: () => {
    throw new Error('denied')
  },
}

describe('playback session storage', () => {
  it('round-trips a session', () => {
    const storage = memoryStorage()
    const session = { station: makeStation(), playing: true }
    expect(writePlaybackSession(session, storage)).toBe(true)
    expect(readPlaybackSession(storage)).toEqual(session)

    clearPlaybackSession(storage)
    expect(readPlaybackSession(storage)).toBeNull()
  })

  it('rejects corrupt, non-object, invalid, or unplayable data', () => {
    expect(parsePlaybackSession(null)).toBeNull()
    expect(parsePlaybackSession('{oops')).toBeNull()
    expect(parsePlaybackSession('[]')).toBeNull()
    expect(parsePlaybackSession(JSON.stringify({ station: { id: 1 }, playing: true }))).toBeNull()
    expect(
      parsePlaybackSession(JSON.stringify({ station: makeStation(null), playing: true })),
    ).toBeNull()
  })

  it('treats anything but playing === true as paused', () => {
    const raw = JSON.stringify({ station: makeStation(), playing: 'yes' })
    expect(parsePlaybackSession(raw)?.playing).toBe(false)
  })

  it('survives storage that throws', () => {
    expect(readPlaybackSession(throwingStorage)).toBeNull()
    expect(writePlaybackSession({ station: makeStation(), playing: true }, throwingStorage)).toBe(
      false,
    )
    expect(() => clearPlaybackSession(throwingStorage)).not.toThrow()
    expect(PLAYBACK_SESSION_STORAGE_KEY).toBe('antenna:playback:v1')
  })
})
