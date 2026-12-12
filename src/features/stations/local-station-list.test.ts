import { describe, expect, it } from 'vitest'
import type { Station } from '@/domain/station'
import {
  createFrozenStationList,
  createLocalStationList,
} from '@/features/stations/local-station-list'

function station(id: string): Station {
  return {
    id,
    name: id,
    slug: id,
    country: 'Brazil',
    countryCode: 'BR',
    language: 'portuguese',
    streamUrl: `https://stream.example.com/${id}`,
    homepageUrl: null,
    logoUrl: null,
    tags: [],
  }
}

const ids = (list: { getSnapshot: () => { items: Station[] } }) =>
  list.getSnapshot().items.map((item) => item.id)

describe('createLocalStationList', () => {
  it('exposes a finished list and ignores paging', async () => {
    const list = createLocalStationList([station('a'), station('b')])

    await list.load()
    await list.loadMore()

    expect(ids(list)).toEqual(['a', 'b'])
    expect(list.randomSample).toBe(false)
    expect(list.getSnapshot()).toMatchObject({
      hasMore: false,
      loading: false,
      loadingMore: false,
      error: null,
    })
  })
})

describe('createFrozenStationList', () => {
  it('keeps the order from when the list opened', () => {
    const list = createFrozenStationList([station('a'), station('b'), station('c')])

    list.setItems([station('c'), station('a'), station('b')])

    expect(ids(list)).toEqual(['a', 'b', 'c'])
  })

  it('puts stations that were not in the opening order first', () => {
    const list = createFrozenStationList([station('a'), station('b')])

    list.setItems([station('b'), station('fresh'), station('a')])

    expect(ids(list)).toEqual(['fresh', 'a', 'b'])
  })

  it('does not notify subscribers when the ordered stations are unchanged', () => {
    const opening = [station('a'), station('b')]
    const list = createFrozenStationList(opening)
    let calls = 0
    list.subscribe(() => {
      calls += 1
    })

    list.setItems(opening)

    expect(calls).toBe(0)
  })
})
