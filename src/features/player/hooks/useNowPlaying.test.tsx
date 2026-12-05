// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { NowPlaying } from '@/domain/nowPlaying'
import { useNowPlaying } from '@/features/player/hooks/useNowPlaying'

function Harness({
  stationId,
  isPlaying,
  pollIntervalMs,
  onValue,
}: {
  stationId: string | null
  isPlaying: boolean
  pollIntervalMs?: number
  onValue: (value: NowPlaying | null) => void
}) {
  const value = useNowPlaying({ stationId, isPlaying, pollIntervalMs })
  onValue(value)
  return null
}

function makeResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

describe('useNowPlaying', () => {
  let container: HTMLDivElement
  let root: Root
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    globalThis.fetch = originalFetch
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('does not fetch when paused and polls immediately + on interval when playing', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeResponse({
          data: {
            stationId: 'st-1',
            supported: true,
            nowPlaying: { raw: 'Miles Davis - So What', artist: 'Miles Davis', title: 'So What' },
          },
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          data: {
            stationId: 'st-1',
            supported: true,
            nowPlaying: {
              raw: 'Bill Evans - Peace Piece',
              artist: 'Bill Evans',
              title: 'Peace Piece',
            },
          },
        }),
      )
    globalThis.fetch = fetchMock

    let latest: NowPlaying | null = null

    await act(async () => {
      root.render(
        <Harness
          stationId="st-1"
          isPlaying={false}
          pollIntervalMs={5000}
          onValue={(v) => {
            latest = v
          }}
        />,
      )
    })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(latest).toBeNull()

    await act(async () => {
      root.render(
        <Harness
          stationId="st-1"
          isPlaying={true}
          pollIntervalMs={5000}
          onValue={(v) => {
            latest = v
          }}
        />,
      )
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/radio/now-playing?stationId=st-1',
      expect.objectContaining({ method: 'GET' }),
    )
    expect(latest).toEqual({
      raw: 'Miles Davis - So What',
      artist: 'Miles Davis',
      title: 'So What',
    })

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(latest).toEqual({
      raw: 'Bill Evans - Peace Piece',
      artist: 'Bill Evans',
      title: 'Peace Piece',
    })
  })

  it('stops polling when the server reports supported: false', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeResponse({
        data: { stationId: 'st-no-icy', supported: false, nowPlaying: null },
      }),
    )
    globalThis.fetch = fetchMock

    let latest: NowPlaying | null = null

    await act(async () => {
      root.render(
        <Harness
          stationId="st-no-icy"
          isPlaying={true}
          pollIntervalMs={5000}
          onValue={(v) => {
            latest = v
          }}
        />,
      )
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(latest).toBeNull()

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('keeps polling and preserves metadata when the server reports a transient failure', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeResponse({
          data: {
            stationId: 'st-1',
            supported: true,
            nowPlaying: { raw: 'Artist - Song', artist: 'Artist', title: 'Song' },
          },
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          data: { stationId: 'st-1', supported: false, nowPlaying: null, transient: true },
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          data: {
            stationId: 'st-1',
            supported: true,
            nowPlaying: { raw: 'Artist - Song 2', artist: 'Artist', title: 'Song 2' },
          },
        }),
      )
    globalThis.fetch = fetchMock

    let latest: NowPlaying | null = null

    await act(async () => {
      root.render(
        <Harness
          stationId="st-1"
          isPlaying={true}
          pollIntervalMs={5000}
          onValue={(v) => {
            latest = v
          }}
        />,
      )
    })
    expect(latest).toEqual({ raw: 'Artist - Song', artist: 'Artist', title: 'Song' })

    // Transient failure: keeps polling, leaves the last known metadata in place.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(latest).toEqual({ raw: 'Artist - Song', artist: 'Artist', title: 'Song' })

    // Recovers on the next successful poll.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(latest).toEqual({ raw: 'Artist - Song 2', artist: 'Artist', title: 'Song 2' })
  })

  it('clears metadata immediately when switching stations', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeResponse({
          data: {
            stationId: 'st-1',
            supported: true,
            nowPlaying: { raw: 'Artist A - Track A', artist: 'Artist A', title: 'Track A' },
          },
        }),
      )
      .mockImplementationOnce(() => new Promise(() => {}))
    globalThis.fetch = fetchMock

    let latest: NowPlaying | null = null

    await act(async () => {
      root.render(
        <Harness
          stationId="st-1"
          isPlaying={true}
          onValue={(v) => {
            latest = v
          }}
        />,
      )
    })
    expect(latest).toEqual({
      raw: 'Artist A - Track A',
      artist: 'Artist A',
      title: 'Track A',
    })

    await act(async () => {
      root.render(
        <Harness
          stationId="st-2"
          isPlaying={true}
          onValue={(v) => {
            latest = v
          }}
        />,
      )
    })
    expect(latest).toBeNull()
  })

  it('pauses polling while tab is hidden and resumes when visible again', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeResponse({
        data: {
          stationId: 'st-1',
          supported: true,
          nowPlaying: { raw: 'Artist - Song', artist: 'Artist', title: 'Song' },
        },
      }),
    )
    globalThis.fetch = fetchMock

    await act(async () => {
      root.render(
        <Harness stationId="st-1" isPlaying={true} pollIntervalMs={5000} onValue={() => {}} />,
      )
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)

    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
      await vi.advanceTimersByTimeAsync(15_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)

    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
