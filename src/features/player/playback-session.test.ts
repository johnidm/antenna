// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import type { Station } from '@/domain/station'
import {
  clearPlaybackSession,
  noteStreamStatus,
  PLAYBACK_SESSION_STORAGE_KEY,
  parsePlaybackSession,
  readPlaybackSession,
  recordPlayed,
  resetPlaybackSession,
  restorePlaybackSession,
  writePlaybackSession,
} from '@/features/player/playback-session'
import { PLAYBACK_TRAIL_STORAGE_KEY } from '@/features/player/playback-trail'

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
    const session = {
      station: makeStation(),
      playing: true,
      trail: [makeStation()],
      offlineStationIds: ['st-dead'],
    }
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
    expect(
      writePlaybackSession(
        { station: makeStation(), playing: true, trail: [], offlineStationIds: [] },
        throwingStorage,
      ),
    ).toBe(false)
    expect(() => clearPlaybackSession(throwingStorage)).not.toThrow()
    expect(PLAYBACK_SESSION_STORAGE_KEY).toBe('antenna:playback:v1')
  })

  it('reads a trail saved before it lived in the restore record', () => {
    const storage = memoryStorage()
    const station = makeStation()
    storage.setItem(PLAYBACK_SESSION_STORAGE_KEY, JSON.stringify({ station, playing: false }))
    storage.setItem(PLAYBACK_TRAIL_STORAGE_KEY, JSON.stringify([station]))

    expect(readPlaybackSession(storage)?.trail).toEqual([station])
  })

  it('brings offline stations back with the restore record', () => {
    window.sessionStorage.clear()
    resetPlaybackSession()
    recordPlayed(makeStation())
    noteStreamStatus('st-1', 'offline')

    expect(readPlaybackSession()?.offlineStationIds).toEqual(['st-1'])

    resetPlaybackSession()
    expect(restorePlaybackSession()?.offlineStationIds).toEqual(['st-1'])

    window.sessionStorage.clear()
    resetPlaybackSession()
  })
})
