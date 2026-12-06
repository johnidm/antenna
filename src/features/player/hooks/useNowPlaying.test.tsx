// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type UseNowPlayingResult, useNowPlaying } from '@/features/player/hooks/useNowPlaying'

function Harness({
  stationId,
  isPlaying,
  pollIntervalMs,
  onValue,
}: {
  stationId: string | null
  isPlaying: boolean
  pollIntervalMs?: number
  onValue: (value: UseNowPlayingResult) => void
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

    let latest: UseNowPlayingResult = { nowPlaying: null, streamInfo: null, trackHistory: [] }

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
    expect(latest.nowPlaying).toBeNull()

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
    expect(latest.nowPlaying).toEqual({
      raw: 'Miles Davis - So What',
      artist: 'Miles Davis',
      title: 'So What',
    })
    expect(latest.trackHistory.map((h) => h.track.title)).toEqual(['So What'])

    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(latest.nowPlaying).toEqual({
      raw: 'Bill Evans - Peace Piece',
      artist: 'Bill Evans',
      title: 'Peace Piece',
    })
    expect(latest.trackHistory.map((h) => h.track.title)).toEqual(['Peace Piece', 'So What'])
  })

  it('stops polling when the server reports supported: false while retaining streamInfo', async () => {
    const streamInfo = {
      codec: 'MP3',
      bitrateKbps: 128,
      sampleRateHz: 44100,
      channels: 2,
      genre: null,
      description: null,
      icyName: null,
    }
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      makeResponse({
        data: { stationId: 'st-no-icy', supported: false, nowPlaying: null, streamInfo },
      }),
    )
    globalThis.fetch = fetchMock

    let latest: UseNowPlayingResult = { nowPlaying: null, streamInfo: null, trackHistory: [] }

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
    expect(latest.nowPlaying).toBeNull()
    expect(latest.streamInfo).toEqual(streamInfo)

    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('keeps polling and preserves metadata and streamInfo when the server reports a transient failure', async () => {
    const streamInfo = {
      codec: 'MP3',
      bitrateKbps: 192,
      sampleRateHz: 44100,
      channels: 2,
      genre: 'Jazz',
      description: 'Live jazz',
      icyName: 'Jazz FM',
    }
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        makeResponse({
          data: {
            stationId: 'st-1',
            supported: true,
            nowPlaying: { raw: 'Artist - Song', artist: 'Artist', title: 'Song' },
            streamInfo,
            transient: false,
          },
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          data: {
            stationId: 'st-1',
            supported: false,
            nowPlaying: null,
            streamInfo: null,
            transient: true,
          },
        }),
      )
      .mockResolvedValueOnce(
        makeResponse({
          data: {
            stationId: 'st-1',
            supported: true,
            nowPlaying: { raw: 'Artist - Song 2', artist: 'Artist', title: 'Song 2' },
            streamInfo,
            transient: false,
          },
        }),
      )
    globalThis.fetch = fetchMock

    let latest: UseNowPlayingResult = { nowPlaying: null, streamInfo: null, trackHistory: [] }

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
    expect(latest.nowPlaying).toEqual({ raw: 'Artist - Song', artist: 'Artist', title: 'Song' })
    expect(latest.streamInfo).toEqual(streamInfo)

    // Transient failure: keeps polling, leaves the last known metadata and streamInfo in place.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(latest.nowPlaying).toEqual({ raw: 'Artist - Song', artist: 'Artist', title: 'Song' })
    expect(latest.streamInfo).toEqual(streamInfo)

    // Recovers on the next successful poll.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000)
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(latest.nowPlaying).toEqual({ raw: 'Artist - Song 2', artist: 'Artist', title: 'Song 2' })
    expect(latest.streamInfo).toEqual(streamInfo)
  })

  it('clears metadata and trackHistory immediately when switching stations', async () => {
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

    let latest: UseNowPlayingResult = { nowPlaying: null, streamInfo: null, trackHistory: [] }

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
    expect(latest.nowPlaying).toEqual({
      raw: 'Artist A - Track A',
      artist: 'Artist A',
      title: 'Track A',
    })
    expect(latest.trackHistory).toHaveLength(1)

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
    expect(latest.nowPlaying).toBeNull()
    expect(latest.trackHistory).toEqual([])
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
