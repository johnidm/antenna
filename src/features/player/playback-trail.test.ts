import { describe, expect, it } from 'vitest'
import type { Station } from '@/domain/station'
import {
  appendToTrail,
  findPreviousInTrail,
  MAX_TRAIL_ITEMS,
  parsePlaybackTrail,
} from '@/features/player/playback-trail'

function makeStation(
  id: string,
  streamUrl: string | null = `https://s.example.com/${id}`,
): Station {
  return {
    id,
    name: id,
    slug: id,
    country: null,
    countryCode: null,
    language: null,
    streamUrl,
    homepageUrl: null,
    logoUrl: null,
    tags: [],
  }
}

const ids = (stations: Station[]) => stations.map((station) => station.id)

describe('playback trail', () => {
  it('keeps repeat visits but not consecutive replays', () => {
    const trail = ['a', 'b', 'b', 'a'].reduce<Station[]>(
      (acc, id) => appendToTrail(acc, makeStation(id)),
      [],
    )

    expect(ids(trail)).toEqual(['a', 'b', 'a'])
  })

  it('drops the oldest entries past the limit', () => {
    let trail: Station[] = []
    for (let i = 0; i <= MAX_TRAIL_ITEMS; i++) {
      trail = appendToTrail(trail, makeStation(`st-${i}`))
    }

    expect(trail).toHaveLength(MAX_TRAIL_ITEMS)
    expect(trail[0].id).toBe('st-1')
  })

  it('skips the current and offline stations when looking back', () => {
    const trail = ['a', 'b', 'c'].map((id) => makeStation(id))

    expect(findPreviousInTrail(trail, 'c', (id) => id === 'b')).toBe(0)
    expect(findPreviousInTrail([trail[0]], 'a', () => false)).toBe(-1)
  })

  it('ignores corrupt and unplayable stored entries', () => {
    expect(parsePlaybackTrail('{oops')).toEqual([])
    expect(parsePlaybackTrail('{}')).toEqual([])
    expect(
      ids(parsePlaybackTrail(JSON.stringify([makeStation('a', null), 1, makeStation('b')]))),
    ).toEqual(['b'])
  })
})
