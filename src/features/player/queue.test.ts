import { describe, expect, it, vi } from 'vitest'
import type { FetchStationsInput, Station } from '@/domain/station'
import { createQueue, type QueueSource } from '@/features/player/queue'
import type { StationPage } from '@/features/stations/station-list'

function station(
  id: string,
  streamUrl: string | null = `https://stream.example.com/${id}`,
): Station {
  return {
    id,
    name: id,
    slug: id,
    country: 'Brazil',
    countryCode: 'BR',
    language: 'portuguese',
    streamUrl,
    homepageUrl: null,
    logoUrl: null,
    tags: [],
  }
}

function page(ids: string[], hasMore = false): StationPage {
  return { ok: true, items: ids.map((id) => station(id)), hasMore }
}

function source(ids: string[], extra: Partial<QueueSource> = {}): QueueSource {
  return { items: ids.map((id) => station(id)), hasMore: false, ...extra }
}

const neverOffline = () => false
const notStale = () => false

describe('createQueue', () => {
  it('plays the next station in hand and skips ones that cannot play', () => {
    const fetchPage = vi.fn<(input: FetchStationsInput) => Promise<StationPage>>()
    const queue = createQueue({ fetchPage })
    queue.adopt({
      items: [station('a'), station('silent', null), station('b')],
      hasMore: false,
    })

    expect(queue.inHand('a', neverOffline)?.id).toBe('b')
    expect(queue.inHand('b', neverOffline)).toBeNull()
    expect(queue.hasNext('b', neverOffline)).toBe(false)
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('skips stations marked offline', () => {
    const queue = createQueue({ fetchPage: vi.fn() })
    queue.adopt(source(['a', 'dead', 'c']))

    expect(queue.inHand('a', (id) => id === 'dead')?.id).toBe('c')
  })

  it('does not continue a recommendation sample', async () => {
    const fetchPage = vi.fn<(input: FetchStationsInput) => Promise<StationPage>>()
    const queue = createQueue({ fetchPage })
    queue.adopt(source(['a'], { hasMore: true, randomSample: true }))

    expect(queue.getSnapshot().hasMore).toBe(false)
    await expect(queue.continue(neverOffline, notStale)).resolves.toEqual({ kind: 'end' })
    expect(fetchPage).not.toHaveBeenCalled()
  })

  it('continues a filtered list from its last station, including one that cannot play', async () => {
    const fetchPage = vi.fn<(input: FetchStationsInput) => Promise<StationPage>>()
    fetchPage.mockResolvedValueOnce({
      ok: true,
      items: [station('silent', null), station('c')],
      hasMore: false,
    })
    const queue = createQueue({ fetchPage })
    queue.adopt({
      items: [station('a'), station('b')],
      filters: { query: 'jazz', country: 'Japan' },
      hasMore: true,
    })

    await expect(queue.continue(neverOffline, notStale)).resolves.toMatchObject({
      kind: 'play',
      station: { id: 'c' },
    })
    expect(fetchPage).toHaveBeenCalledWith({
      query: 'jazz',
      country: 'Japan',
      cursorId: 'b',
      pageSize: 32,
    })
    expect(queue.getSnapshot().items.map((item) => item.id)).toEqual(['a', 'b', 'c'])
    expect(queue.getSnapshot()).toMatchObject({ hasMore: false, loading: false })
  })

  it('asks again when a page has nobody new to play', async () => {
    const fetchPage = vi.fn<(input: FetchStationsInput) => Promise<StationPage>>()
    fetchPage.mockResolvedValueOnce(page(['a'], true)).mockResolvedValueOnce(page(['b']))
    const queue = createQueue({ fetchPage })
    queue.adopt(source(['a'], { hasMore: true }))

    await expect(queue.continue((id) => id === 'a', notStale)).resolves.toMatchObject({
      kind: 'play',
      station: { id: 'b' },
    })
    expect(fetchPage).toHaveBeenCalledTimes(2)
    expect(fetchPage).toHaveBeenLastCalledWith({ cursorId: 'a', pageSize: 32 })
  })

  it('drops a page when the queue is adopted again', async () => {
    let resolvePage: (page: StationPage) => void = () => {}
    const fetchPage = vi.fn(
      () =>
        new Promise<StationPage>((resolve) => {
          resolvePage = resolve
        }),
    )
    const queue = createQueue({ fetchPage })
    queue.adopt(source(['a'], { hasMore: true, filters: { country: 'Brazil' } }))

    const pending = queue.continue(neverOffline, notStale)
    expect(queue.getSnapshot().loading).toBe(true)

    queue.adopt(source(['j'], { filters: { country: 'Japan' } }))
    resolvePage(page(['stale']))
    await expect(pending).resolves.toEqual({ kind: 'stale' })

    expect(queue.getSnapshot().items.map((item) => item.id)).toEqual(['j'])
    expect(queue.getSnapshot()).toMatchObject({ loading: false, filters: { country: 'Japan' } })
  })

  it('drops a page when the caller says the play is stale', async () => {
    let resolvePage: (page: StationPage) => void = () => {}
    const fetchPage = vi.fn(
      () =>
        new Promise<StationPage>((resolve) => {
          resolvePage = resolve
        }),
    )
    const queue = createQueue({ fetchPage })
    queue.adopt(source(['a'], { hasMore: true }))
    let stale = false

    const pending = queue.continue(neverOffline, () => stale)
    stale = true
    resolvePage(page(['b']))
    await expect(pending).resolves.toEqual({ kind: 'stale' })
    expect(queue.getSnapshot().items.map((item) => item.id)).toEqual(['a'])
    expect(queue.getSnapshot().loading).toBe(false)
  })

  it('reports a failed page without changing the queue', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchPage = vi.fn<(input: FetchStationsInput) => Promise<StationPage>>()
    fetchPage.mockRejectedValueOnce(new Error('network'))
    const queue = createQueue({ fetchPage })
    queue.adopt(source(['a'], { hasMore: true }))

    await expect(queue.continue(neverOffline, notStale)).resolves.toEqual({ kind: 'failed' })
    expect(queue.getSnapshot()).toMatchObject({ hasMore: true, loading: false })
    expect(consoleError).toHaveBeenCalledTimes(1)
    consoleError.mockRestore()
  })
})
