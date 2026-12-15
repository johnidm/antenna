import { describe, expect, it } from 'vitest'
import { stationPlayback } from '@/features/player/station-playback'

const playable = { streamUrl: 'https://stream.example.com/live' }
const unavailable = { streamUrl: null }

describe('stationPlayback', () => {
  it.each([
    ['idle', 'idle', 'play'],
    ['buffering', 'connecting', 'pause'],
    ['reconnecting', 'connecting', 'pause'],
    ['online', 'playing', 'pause'],
    ['offline', 'offline', 'retry'],
  ] as const)('with %s status the station is %s and a click will %s', (status, state, action) => {
    expect(stationPlayback(playable, status)).toEqual({ state, action })
  })

  it.each(['idle', 'buffering', 'reconnecting', 'online', 'offline'] as const)(
    'a station with no stream address is unavailable, whatever the status (%s)',
    (status) => {
      expect(stationPlayback(unavailable, status)).toEqual({ state: 'unavailable', action: null })
    },
  )
})
