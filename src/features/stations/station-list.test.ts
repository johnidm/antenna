import { describe, expect, it, vi } from 'vitest'
import type { FetchStationsInput, Station } from '@/domain/station'
import { createStationList, type StationPage } from '@/features/stations/station-list'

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

function page(ids: string[], hasMore = false): StationPage {
  return { ok: true, items: ids.map(station), hasMore }
}

function fakeFetch(...results: StationPage[]) {
  const fetchPage = vi.fn<(input: FetchStationsInput) => Promise<StationPage>>()
  for (const result of results) fetchPage.mockResolvedValueOnce(result)
  return fetchPage
}

const ids = (list: ReturnType<typeof createStationList>) =>
  list.getSnapshot().items.map((item) => item.id)

describe('createStationList', () => {
  it('starts from a server-rendered first page without fetching', async () => {
    const fetchPage = fakeFetch()
    const list = createStationList({ filters: {}, seed: page(['a'], true), fetchPage })

    await list.load()

    expect(ids(list)).toEqual(['a'])
    expect(list.getSnapshot()).toMatchObject({ hasMore: true, loading: false, error: null })
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('fetches the first page once when it has no seed', async () => {
    const fetchPage = fakeFetch(page(['a'], true))
    const list = createStationList({ filters: { countryCode: 'BR' }, fetchPage })
    expect(list.getSnapshot()).toMatchObject({ items: [], loading: true })

    await Promise.all([list.load(), list.load()])

    expect(ids(list)).toEqual(['a'])
    expect(list.getSnapshot().loading).toBe(false)
    expect(fetchPage).toHaveBeenCalledTimes(1)
    expect(fetchPage).toHaveBeenCalledWith({ countryCode: 'BR', pageSize: 32 })
  })

  it('continues a filtered list after its last station', async () => {
    const fetchPage = fakeFetch(page(['b']))
    const list = createStationList({ filters: { tag: 'rock' }, seed: page(['a'], true), fetchPage })

    await list.loadMore()

    expect(fetchPage).toHaveBeenCalledWith({ tag: 'rock', cursorId: 'a', pageSize: 32 })
    expect(ids(list)).toEqual(['a', 'b'])
    expect(list.getSnapshot().hasMore).toBe(false)
  })

  it('draws more random stations without a cursor, dropping repeats', async () => {
    const fetchPage = fakeFetch(page(['a', 'b'], true), page(['a', 'b'], true))
    const list = createStationList({ filters: {}, seed: page(['a'], true), fetchPage })
    expect(list.randomSample).toBe(true)

    await list.loadMore()
    expect(fetchPage).toHaveBeenLastCalledWith({ pageSize: 32 })
    expect(ids(list)).toEqual(['a', 'b'])
    expect(list.getSnapshot().hasMore).toBe(true)

    // A sample with nothing new ends the list rather than asking forever.
    await list.loadMore()
    expect(list.getSnapshot().hasMore).toBe(false)
  })

  it('ignores a second request while a page is loading', async () => {
    const fetchPage = fakeFetch(page(['b'], true))
    const list = createStationList({ filters: { tag: 'rock' }, seed: page(['a'], true), fetchPage })

    const first = list.loadMore()
    expect(list.getSnapshot().loadingMore).toBe(true)
    await Promise.all([first, list.loadMore()])

    expect(fetchPage).toHaveBeenCalledTimes(1)
    expect(list.getSnapshot().loadingMore).toBe(false)
  })

  it('keeps what it has when a page fails, and can try again', async () => {
    const fetchPage = fakeFetch({ ok: false, error: 'Invalid cursor' })
    fetchPage.mockRejectedValueOnce(new Error('offline'))
    fetchPage.mockResolvedValueOnce(page(['b']))
    const list = createStationList({ filters: { tag: 'rock' }, seed: page(['a'], true), fetchPage })

    await list.loadMore()
    expect(list.getSnapshot()).toMatchObject({ hasMore: true, error: 'Invalid cursor' })

    await list.loadMore()
    expect(list.getSnapshot().error).toBe('Failed to load stations')

    await list.loadMore()
    expect(ids(list)).toEqual(['a', 'b'])
    expect(list.getSnapshot().error).toBeNull()
  })

  it('reports a failed first page and has nothing more to load', async () => {
    const fetchPage = fakeFetch()
    const list = createStationList({ filters: {}, seed: { ok: false, error: 'Nope' }, fetchPage })

    await list.loadMore()

    expect(list.getSnapshot()).toMatchObject({ items: [], hasMore: false, error: 'Nope' })
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('notifies subscribers until they unsubscribe', async () => {
    const fetchPage = fakeFetch(page(['b'], true), page(['c']))
    const list = createStationList({ filters: { tag: 'rock' }, seed: page(['a'], true), fetchPage })
    const listener = vi.fn()
    const unsubscribe = list.subscribe(listener)

    await list.loadMore()
    expect(listener).toHaveBeenCalledTimes(2)

    unsubscribe()
    await list.loadMore()
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
