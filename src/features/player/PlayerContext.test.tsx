// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'

const { fetchStationsMock, fetchRandomStationMock } = vi.hoisted(() => ({
  fetchStationsMock: vi.fn(),
  fetchRandomStationMock: vi.fn(),
}))

vi.mock('@/functions/stations.functions', () => ({
  fetchStations: fetchStationsMock,
  fetchRandomStation: fetchRandomStationMock,
}))

import { getHistorySnapshot, syncHistoryFromStorage } from '@/features/history/store'
import { PlayerProvider, usePlayer } from '@/features/player/PlayerContext'
import {
  isStationOffline,
  PLAYBACK_SESSION_STORAGE_KEY,
  readPlaybackSession,
  resetPlaybackSession,
} from '@/features/player/playback-session'
import { resetStreamStatusStore } from '@/features/player/stream-status-store'

function createMockAudioContextCtor<T extends object>(ctx: T) {
  function audioContextCtor() {
    return ctx
  }
  return vi.fn(audioContextCtor)
}

function makeStation(
  id: string,
  name: string,
  streamUrl: string | null = `https://stream.example.com/${id}`,
): Station {
  return {
    id,
    name,
    slug: id,
    country: 'Brazil',
    countryCode: 'BR',
    language: 'portuguese',
    streamUrl,
    homepageUrl: null,
    logoUrl: null,
    tags: ['rock'],
  }
}

function PlayerHarness({ onUpdate }: { onUpdate: (value: ReturnType<typeof usePlayer>) => void }) {
  onUpdate(usePlayer())
  return null
}

describe('PlayerContext filtered queue navigation', () => {
  let container: HTMLDivElement
  let root: Root
  let latestPlayer: ReturnType<typeof usePlayer>

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    fetchStationsMock.mockReset()
    fetchRandomStationMock.mockReset()
    window.localStorage.clear()
    window.sessionStorage.clear()
    syncHistoryFromStorage()
    resetStreamStatusStore()
    resetPlaybackSession()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerHarness
            onUpdate={(value) => {
              latestPlayer = value
            }}
          />
        </PlayerProvider>,
      )
    })
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    window.localStorage.clear()
    window.sessionStorage.clear()
    syncHistoryFromStorage()
    resetStreamStatusStore()
    resetPlaybackSession()
    vi.restoreAllMocks()
  })

  it('records every real playback (direct select, prev/next, queue continuation) in history', async () => {
    const s1 = makeStation('st-1', 'Alpha')
    const s2 = makeStation('st-2', 'Beta')
    const s3 = makeStation('st-3', 'Gamma')

    fetchStationsMock.mockResolvedValue({
      ok: true,
      items: [s3],
      hasMore: false,
      hasPrev: true,
    })

    act(() => {
      latestPlayer.setQueue([s1, s2], { hasMore: true, lastCursorId: s2.id })
    })

    act(() => {
      latestPlayer.playStation(s1)
    })
    expect(getHistorySnapshot().items.map((entry) => entry.station)).toEqual([s1])

    act(() => {
      latestPlayer.playPrev()
    })
    // Already at start of the queue, so playPrev is a no-op here.
    expect(getHistorySnapshot().items.map((entry) => entry.station)).toEqual([s1])

    await act(async () => {
      await latestPlayer.playNext()
    })
    expect(getHistorySnapshot().items.map((entry) => entry.station)).toEqual([s2, s1])

    await act(async () => {
      await latestPlayer.playNext()
    })
    expect(getHistorySnapshot().items.map((entry) => entry.station)).toEqual([s3, s2, s1])

    act(() => {
      latestPlayer.playPrev()
    })
    expect(getHistorySnapshot().items.map((entry) => entry.station)).toEqual([s2, s3, s1])
  })

  it('walks Previous back through played stations, regardless of the queue', () => {
    const s1 = makeStation('st-1', 'Alpha')
    const s2 = makeStation('st-2', 'Beta')
    const s3 = makeStation('st-3', 'Gamma')

    // Played out of list order, then the queue is replaced by an unrelated one.
    for (const station of [s3, s1, s2]) {
      act(() => {
        latestPlayer.playStation(station)
      })
    }
    act(() => {
      latestPlayer.setQueue([makeStation('st-9', 'Other')], { hasMore: false })
    })

    act(() => {
      latestPlayer.playPrev()
    })
    expect(latestPlayer.currentStation?.id).toBe('st-1')

    act(() => {
      latestPlayer.playPrev()
    })
    expect(latestPlayer.currentStation?.id).toBe('st-3')
    expect(latestPlayer.atStart).toBe(true)
  })

  it('does not record history when a station is only silently preselected', () => {
    const s1 = makeStation('st-1', 'Alpha')

    act(() => {
      latestPlayer.setCurrentStation(s1)
    })

    expect(getHistorySnapshot().items).toEqual([])
  })

  it('steps Next through playable stations and Prev back through played ones', async () => {
    const s1 = makeStation('st-1', 'Alpha')
    const offline = makeStation('st-offline', 'Offline', null)
    const s2 = makeStation('st-2', 'Beta')
    const s3 = makeStation('st-3', 'Gamma')

    act(() => {
      latestPlayer.setQueue([s1, offline, s2, s3], {
        query: 'rock',
        country: 'Brazil',
        hasMore: false,
        lastCursorId: s3.id,
      })
      latestPlayer.setCurrentStation(s1)
    })

    expect(latestPlayer.atStart).toBe(true)
    expect(latestPlayer.atEnd).toBe(false)
    expect(latestPlayer.playRequestId).toBe(0)

    const afterFirstSelect = latestPlayer.playRequestId
    await act(async () => {
      await latestPlayer.playNext()
    })
    expect(latestPlayer.currentStation?.id).toBe('st-2')
    expect(latestPlayer.playRequestId).toBe(afterFirstSelect + 1)
    // The preselected Alpha was never played, so there is nothing to go back to yet.
    expect(latestPlayer.atStart).toBe(true)
    expect(latestPlayer.atEnd).toBe(false)

    const afterFirstNext = latestPlayer.playRequestId
    await act(async () => {
      await latestPlayer.playNext()
    })
    expect(latestPlayer.currentStation?.id).toBe('st-3')
    expect(latestPlayer.playRequestId).toBe(afterFirstNext + 1)
    expect(latestPlayer.atStart).toBe(false)
    expect(latestPlayer.atEnd).toBe(true)

    const afterSecondNext = latestPlayer.playRequestId
    act(() => {
      latestPlayer.playPrev()
    })
    expect(latestPlayer.currentStation?.id).toBe('st-2')
    expect(latestPlayer.playRequestId).toBe(afterSecondNext + 1)
    expect(fetchStationsMock).not.toHaveBeenCalled()
  })

  it('fetches the next filtered page when playNext reaches end of queue with hasMore=true', async () => {
    const s1 = makeStation('st-1', 'Alpha')
    const s2 = makeStation('st-2', 'Beta')
    const s3 = makeStation('st-3', 'Gamma')

    fetchStationsMock.mockResolvedValue({
      ok: true,
      items: [makeStation('st-off', 'No Stream', null), s3],
      hasMore: false,
      hasPrev: true,
    })

    act(() => {
      latestPlayer.setQueue([s1, s2], {
        query: 'jazz',
        country: 'Japan',
        hasMore: true,
        lastCursorId: s2.id,
      })
      latestPlayer.setCurrentStation(s2)
    })

    expect(latestPlayer.atEnd).toBe(false)
    const beforeContinuation = latestPlayer.playRequestId

    await act(async () => {
      await latestPlayer.playNext()
    })

    expect(fetchStationsMock).toHaveBeenCalledWith({
      data: {
        query: 'jazz',
        country: 'Japan',
        cursorId: 'st-2',
        pageSize: 32,
      },
    })
    expect(latestPlayer.currentStation?.id).toBe('st-3')
    expect(latestPlayer.playRequestId).toBe(beforeContinuation + 1)
    expect(latestPlayer.atEnd).toBe(true)
    expect(latestPlayer.loading).toBe(false)
  })

  it('recovers cleanly when next-page fetch fails', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const s1 = makeStation('st-1', 'Alpha')
    fetchStationsMock.mockRejectedValue(new Error('network error'))

    act(() => {
      latestPlayer.setQueue([s1], {
        query: 'rock',
        hasMore: true,
        lastCursorId: s1.id,
      })
      latestPlayer.setCurrentStation(s1)
    })
    const beforeFailedNext = latestPlayer.playRequestId

    await act(async () => {
      await latestPlayer.playNext()
    })

    expect(latestPlayer.currentStation?.id).toBe('st-1')
    expect(latestPlayer.playRequestId).toBe(beforeFailedNext)
    expect(latestPlayer.loading).toBe(false)
    expect(consoleErrorSpy).toHaveBeenCalledTimes(1)
    consoleErrorSpy.mockRestore()
  })

  it('increments playRequestId from playStation without requiring a station change', () => {
    const s1 = makeStation('st-1', 'Alpha')

    act(() => {
      latestPlayer.setQueue([s1], { hasMore: false, lastCursorId: s1.id })
      latestPlayer.setCurrentStation(s1)
    })
    expect(latestPlayer.playRequestId).toBe(0)

    act(() => {
      latestPlayer.playStation(s1)
    })
    expect(latestPlayer.currentStation?.id).toBe('st-1')
    expect(latestPlayer.playRequestId).toBe(1)

    act(() => {
      latestPlayer.playStation(s1)
    })
    expect(latestPlayer.playRequestId).toBe(2)
  })

  it('discards stale playNext results when the queue is replaced mid-fetch', async () => {
    const brazilEnd = makeStation('br-1', 'Brazil FM')
    const japanStart = makeStation('jp-1', 'Tokyo FM')
    const staleContinuation = makeStation('br-2', 'Brazil Two')

    let resolveFetch: ((value: unknown) => void) | undefined
    fetchStationsMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve
        }),
    )

    act(() => {
      latestPlayer.setQueue([brazilEnd], {
        query: undefined,
        country: 'Brazil',
        hasMore: true,
        lastCursorId: brazilEnd.id,
      })
      latestPlayer.setCurrentStation(brazilEnd)
    })

    let playNextPromise: Promise<void>
    act(() => {
      playNextPromise = latestPlayer.playNext()
    })

    expect(latestPlayer.loading).toBe(true)

    act(() => {
      latestPlayer.setQueue([japanStart], {
        country: 'Japan',
        hasMore: false,
        lastCursorId: japanStart.id,
      })
      latestPlayer.setCurrentStation(japanStart)
    })

    await act(async () => {
      resolveFetch?.({
        ok: true,
        items: [staleContinuation],
        hasMore: false,
        hasPrev: true,
      })
      await playNextPromise
    })

    expect(latestPlayer.currentStation?.id).toBe('jp-1')
    expect(latestPlayer.atEnd).toBe(true)
    expect(latestPlayer.loading).toBe(false)
  })

  it('does not mark the next station offline when switching away from a failed one', () => {
    const s1 = makeStation('st-1', 'Alpha')
    const s2 = makeStation('st-2', 'Beta')

    act(() => {
      latestPlayer.playStation(s1)
    })
    act(() => {
      container.ownerDocument.querySelector('audio')?.dispatchEvent(new Event('error'))
    })
    expect(isStationOffline(s1.id)).toBe(true)

    act(() => {
      latestPlayer.playStation(s2)
    })

    expect(isStationOffline(s2.id)).toBe(false)
    expect(latestPlayer.status).toBe('buffering')
  })

  it('keeps the station picked while Next was still loading a page', async () => {
    const s1 = makeStation('st-1', 'Alpha')
    const picked = makeStation('st-picked', 'Picked')
    let resolvePage: (value: unknown) => void = () => {}
    fetchStationsMock.mockReturnValue(
      new Promise((resolve) => {
        resolvePage = resolve
      }),
    )

    act(() => {
      latestPlayer.setQueue([s1], { hasMore: true, lastCursorId: s1.id })
    })
    act(() => {
      latestPlayer.playStation(s1)
    })

    let pendingNext: Promise<void> = Promise.resolve()
    act(() => {
      pendingNext = latestPlayer.playNext()
    })
    act(() => {
      latestPlayer.playStation(picked)
    })
    await act(async () => {
      resolvePage({
        ok: true,
        items: [makeStation('st-2', 'Beta')],
        hasMore: false,
        hasPrev: true,
      })
      await pendingNext
    })

    expect(latestPlayer.currentStation?.id).toBe(picked.id)
    expect(latestPlayer.loading).toBe(false)
  })

  it('plays a random station using active queue filters and excludeId, recording playback in history', async () => {
    const current = makeStation('st-1', 'Alpha')
    const surprise = makeStation('st-rand', 'Surprise FM')

    fetchRandomStationMock.mockResolvedValue({
      ok: true,
      station: surprise,
    })

    act(() => {
      latestPlayer.setQueue([current], {
        country: 'Brazil',
        tag: 'jazz',
        hasMore: false,
        lastCursorId: current.id,
      })
      latestPlayer.setCurrentStation(current)
    })

    const beforeRandom = latestPlayer.playRequestId
    await act(async () => {
      await latestPlayer.playRandom()
    })

    expect(fetchRandomStationMock).toHaveBeenCalledWith({
      data: {
        country: 'Brazil',
        tag: 'jazz',
        excludeId: 'st-1',
      },
    })
    expect(latestPlayer.currentStation?.id).toBe('st-rand')
    expect(latestPlayer.playRequestId).toBe(beforeRandom + 1)
    expect(latestPlayer.randomLoading).toBe(false)
    expect(getHistorySnapshot().items.map((entry) => entry.station)).toEqual([surprise])
  })

  it('respects explicit filter overrides in playRandom and discards stale results when playStation interrupts', async () => {
    const manual = makeStation('st-manual', 'Manual FM')
    const staleRandom = makeStation('st-stale', 'Stale FM')

    let resolveRandom: ((value: unknown) => void) | undefined
    fetchRandomStationMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRandom = resolve
        }),
    )

    let randomPromise: Promise<void>
    act(() => {
      randomPromise = latestPlayer.playRandom({ country: 'Japan' })
    })

    expect(latestPlayer.randomLoading).toBe(true)
    expect(fetchRandomStationMock).toHaveBeenCalledWith({
      data: { country: 'Japan' },
    })

    // User manually selects another station before random resolves
    act(() => {
      latestPlayer.playStation(manual)
    })

    await act(async () => {
      resolveRandom?.({ ok: true, station: staleRandom })
      await randomPromise
    })

    expect(latestPlayer.currentStation?.id).toBe('st-manual')
    expect(latestPlayer.randomLoading).toBe(false)
  })

  it('recovers cleanly when fetchRandomStation fails or returns ok:false', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const current = makeStation('st-1', 'Alpha')

    act(() => {
      latestPlayer.setCurrentStation(current)
    })

    fetchRandomStationMock.mockResolvedValueOnce({
      ok: false,
      reason: 'not_found',
      error: 'No playable station found',
    })
    await act(async () => {
      await latestPlayer.playRandom()
    })
    expect(latestPlayer.currentStation?.id).toBe('st-1')
    expect(latestPlayer.randomLoading).toBe(false)

    fetchRandomStationMock.mockRejectedValueOnce(new Error('network error'))
    await act(async () => {
      await latestPlayer.playRandom()
    })
    expect(latestPlayer.currentStation?.id).toBe('st-1')
    expect(latestPlayer.randomLoading).toBe(false)
    expect(consoleErrorSpy).toHaveBeenCalledTimes(2)
    consoleErrorSpy.mockRestore()
  })

  it('skips stations marked offline in this session during playNext and playPrev', async () => {
    const s1 = makeStation('st-1', 'Alpha')
    const dead = makeStation('st-dead', 'Dead FM')
    const s3 = makeStation('st-3', 'Gamma')

    act(() => {
      latestPlayer.playStation(dead)
    })
    act(() => {
      container.querySelector('audio')?.dispatchEvent(new Event('error'))
    })
    act(() => {
      latestPlayer.setQueue([s1, dead, s3], {
        hasMore: false,
        lastCursorId: s3.id,
      })
      latestPlayer.playStation(s1)
    })

    await act(async () => {
      await latestPlayer.playNext()
    })
    expect(latestPlayer.currentStation?.id).toBe('st-3')

    act(() => {
      latestPlayer.playPrev()
    })
    expect(latestPlayer.currentStation?.id).toBe('st-1')
  })

  it('fetches next page when all remaining stations in current queue are marked offline', async () => {
    const s1 = makeStation('st-1', 'Alpha')
    const deadLocal = makeStation('st-dead', 'Dead Local')
    const liveNextPage = makeStation('st-next', 'Live Next')

    fetchStationsMock.mockResolvedValue({
      ok: true,
      items: [liveNextPage],
      hasMore: false,
      hasPrev: true,
    })

    act(() => {
      latestPlayer.playStation(deadLocal)
    })
    act(() => {
      container.querySelector('audio')?.dispatchEvent(new Event('error'))
    })
    act(() => {
      latestPlayer.setQueue([s1, deadLocal], {
        hasMore: true,
        lastCursorId: deadLocal.id,
      })
      latestPlayer.setCurrentStation(s1)
    })

    await act(async () => {
      await latestPlayer.playNext()
    })

    expect(fetchStationsMock).toHaveBeenCalledTimes(1)
    expect(latestPlayer.currentStation?.id).toBe('st-next')
  })

  it('exposes real playback state, pause/togglePlay, and volume/mute controls from context', () => {
    const s1 = makeStation('st-1', 'Alpha')

    expect(latestPlayer.isPlaying).toBe(false)
    expect(latestPlayer.isBuffering).toBe(false)
    expect(latestPlayer.volume).toBe(0.8)
    expect(latestPlayer.isMuted).toBe(false)

    act(() => {
      latestPlayer.playStation(s1)
    })

    const audio = container.querySelector('audio') as HTMLAudioElement | null
    expect(audio).not.toBeNull()
    expect(latestPlayer.isBuffering).toBe(true)
    expect(latestPlayer.isPlaying).toBe(false)

    act(() => {
      audio?.dispatchEvent(new Event('playing'))
    })
    expect(latestPlayer.isPlaying).toBe(true)
    expect(latestPlayer.isBuffering).toBe(false)

    act(() => {
      latestPlayer.pause()
    })
    expect(latestPlayer.isPlaying).toBe(false)
    expect(latestPlayer.isBuffering).toBe(false)

    act(() => {
      latestPlayer.toggleMute()
    })
    expect(latestPlayer.isMuted).toBe(true)
    expect(audio?.muted).toBe(true)

    act(() => {
      latestPlayer.setVolume(0.4)
    })
    expect(latestPlayer.volume).toBe(0.4)
    expect(latestPlayer.isMuted).toBe(false)
    expect(audio?.volume).toBeCloseTo(0.4, 2)
    expect(audio?.muted).toBe(false)
  })

  it('starts playback on the newly mounted <audio> when switching between plain and CORS stations', () => {
    const playedElements: HTMLMediaElement[] = []
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
      this: HTMLMediaElement,
    ) {
      playedElements.push(this)
      return Promise.resolve()
    })

    const createMediaElementSource = vi.fn(() => ({
      connect: vi.fn(),
      disconnect: vi.fn(),
    }))
    const createAnalyser = vi.fn(() => ({
      fftSize: 128,
      smoothingTimeConstant: 0.8,
      minDecibels: -85,
      maxDecibels: -18,
      frequencyBinCount: 64,
      connect: vi.fn(),
      disconnect: vi.fn(),
      getByteFrequencyData: vi.fn(),
      getByteTimeDomainData: vi.fn(),
    }))
    const mockCtx = {
      state: 'running' as AudioContextState,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      createMediaElementSource,
      createAnalyser,
    }
    const originalAudioContext = globalThis.AudioContext
    Object.defineProperty(globalThis, 'AudioContext', {
      configurable: true,
      writable: true,
      value: createMockAudioContextCtor(mockCtx),
    })

    try {
      const noCorsStation = makeStation('st-nocors', 'No CORS FM', 'https://nocors.example.com/1')
      const corsStation = makeStation('st-cors', 'CORS FM', 'https://cors.example.com/2')

      // 1. Play non-CORS station: starts in CORS mode, falls back to plain <audio>
      act(() => {
        latestPlayer.playStation(noCorsStation)
      })
      const initialCorsAudio = container.querySelector('audio') as HTMLAudioElement
      expect(initialCorsAudio.getAttribute('crossorigin')).toBe('anonymous')
      expect(playedElements[playedElements.length - 1]).toBe(initialCorsAudio)

      act(() => {
        initialCorsAudio.dispatchEvent(new Event('error'))
      })
      const plainAudio = container.querySelector('audio') as HTMLAudioElement
      expect(plainAudio).not.toBe(initialCorsAudio)
      expect(plainAudio.getAttribute('crossorigin')).toBeNull()
      expect(playedElements[playedElements.length - 1]).toBe(plainAudio)

      act(() => {
        plainAudio.dispatchEvent(new Event('playing'))
      })
      expect(latestPlayer.isPlaying).toBe(true)
      expect(latestPlayer.visualizerMode).toBe('ambient')

      // 2. Switch from plain -> CORS station: play() MUST target the new CORS <audio> element
      act(() => {
        latestPlayer.playStation(corsStation)
      })
      const secondCorsAudio = container.querySelector('audio') as HTMLAudioElement
      expect(secondCorsAudio).not.toBe(plainAudio)
      expect(secondCorsAudio.getAttribute('crossorigin')).toBe('anonymous')
      expect(playedElements[playedElements.length - 1]).toBe(secondCorsAudio)

      act(() => {
        secondCorsAudio.dispatchEvent(new Event('playing'))
      })
      expect(latestPlayer.isPlaying).toBe(true)
      expect(latestPlayer.visualizerMode).toBe('fft')
      expect(createMediaElementSource).toHaveBeenCalledWith(secondCorsAudio)

      // 3. Switch from CORS -> cached non-CORS station: play() MUST target the new plain <audio>
      act(() => {
        latestPlayer.playStation(noCorsStation)
      })
      const backToPlainAudio = container.querySelector('audio') as HTMLAudioElement
      expect(backToPlainAudio).not.toBe(secondCorsAudio)
      expect(backToPlainAudio.getAttribute('crossorigin')).toBeNull()
      expect(playedElements[playedElements.length - 1]).toBe(backToPlainAudio)
    } finally {
      mockCtx.state = 'closed'
      Object.defineProperty(globalThis, 'AudioContext', {
        configurable: true,
        writable: true,
        value: originalAudioContext,
      })
    }
  })

  it('does not attach createMediaElementSource while AudioContext remains suspended', async () => {
    const createMediaElementSource = vi.fn()
    const mockCtx = {
      state: 'suspended' as AudioContextState,
      destination: {},
      resume: vi.fn().mockResolvedValue(undefined),
      createMediaElementSource,
      createAnalyser: vi.fn(),
    }
    const originalAudioContext = globalThis.AudioContext
    const audioContextCtor = createMockAudioContextCtor(mockCtx)
    Object.defineProperty(globalThis, 'AudioContext', {
      configurable: true,
      writable: true,
      value: audioContextCtor,
    })

    try {
      const station = makeStation('st-susp', 'Suspended FM', 'https://suspended.example.com/live')
      act(() => {
        latestPlayer.playStation(station)
      })
      // AudioContext is unlocked synchronously during the play gesture
      expect(audioContextCtor).toHaveBeenCalledTimes(1)
      expect(mockCtx.resume).toHaveBeenCalled()

      const audio = container.querySelector('audio') as HTMLAudioElement
      await act(async () => {
        audio.dispatchEvent(new Event('playing'))
        await Promise.resolve()
      })
      expect(latestPlayer.isPlaying).toBe(true)
      expect(latestPlayer.visualizerMode).toBe('ambient')
      expect(createMediaElementSource).not.toHaveBeenCalled()
    } finally {
      mockCtx.state = 'closed'
      Object.defineProperty(globalThis, 'AudioContext', {
        configurable: true,
        writable: true,
        value: originalAudioContext,
      })
    }
  })

  it.each(['playRandom', 'playNext'] as const)(
    'keeps the player closed when a pending %s resolves after closing',
    async (action) => {
      const current = makeStation('st-1', 'Alpha')
      const late = makeStation('st-late', 'Late FM')
      let resolveFetch: ((value: unknown) => void) | undefined
      const pendingFetch = () =>
        new Promise((resolve) => {
          resolveFetch = resolve
        })
      fetchRandomStationMock.mockImplementation(pendingFetch)
      fetchStationsMock.mockImplementation(pendingFetch)

      act(() => {
        latestPlayer.setQueue([current], { hasMore: true, lastCursorId: current.id })
        latestPlayer.setCurrentStation(current)
      })
      expect(latestPlayer.hasClosedPlayer).toBe(false)

      let pending: Promise<void> | undefined
      act(() => {
        pending = latestPlayer[action]()
      })
      act(() => {
        latestPlayer.closePlayer()
      })
      await act(async () => {
        resolveFetch?.({ ok: true, station: late, items: [late], hasMore: false, hasPrev: true })
        await pending
      })

      expect(latestPlayer.currentStation).toBeNull()
      expect(latestPlayer.hasClosedPlayer).toBe(true)
      expect(latestPlayer.loading).toBe(false)
      expect(latestPlayer.randomLoading).toBe(false)
    },
  )
})

describe('PlayerContext playback session across reloads', () => {
  let container: HTMLDivElement
  let root: Root
  let latestPlayer: ReturnType<typeof usePlayer>
  let playSpy: ReturnType<typeof vi.spyOn>

  function mountProvider() {
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerHarness
            onUpdate={(value) => {
              latestPlayer = value
            }}
          />
        </PlayerProvider>,
      )
    })
  }

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    window.localStorage.clear()
    window.sessionStorage.clear()
    syncHistoryFromStorage()
    resetStreamStatusStore()
    resetPlaybackSession()
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    window.localStorage.clear()
    window.sessionStorage.clear()
    syncHistoryFromStorage()
    resetStreamStatusStore()
    resetPlaybackSession()
    vi.restoreAllMocks()
  })

  it('restores and resumes the station that was playing before a reload', () => {
    const s1 = makeStation('st-1', 'Alpha')
    window.sessionStorage.setItem(
      PLAYBACK_SESSION_STORAGE_KEY,
      JSON.stringify({ station: s1, playing: true }),
    )

    mountProvider()

    expect(latestPlayer.currentStation?.id).toBe(s1.id)
    expect(playSpy).toHaveBeenCalledTimes(1)
    expect(latestPlayer.isBuffering).toBe(true)
    // Resuming after a reload is not a new listen.
    expect(getHistorySnapshot().items).toEqual([])
  })

  it('keeps Previous working after a reload', () => {
    const s1 = makeStation('st-1', 'Alpha')
    const s2 = makeStation('st-2', 'Beta')

    mountProvider()
    act(() => {
      latestPlayer.playStation(s1)
    })
    act(() => {
      latestPlayer.playStation(s2)
    })
    act(() => {
      root.unmount()
    })
    container.remove()

    mountProvider()
    expect(latestPlayer.atStart).toBe(false)
    act(() => {
      latestPlayer.playPrev()
    })
    expect(latestPlayer.currentStation?.id).toBe(s1.id)
  })

  it('restores a paused station without starting playback', () => {
    const s1 = makeStation('st-1', 'Alpha')
    window.sessionStorage.setItem(
      PLAYBACK_SESSION_STORAGE_KEY,
      JSON.stringify({ station: s1, playing: false }),
    )

    mountProvider()

    expect(latestPlayer.currentStation?.id).toBe(s1.id)
    expect(playSpy).not.toHaveBeenCalled()
  })

  it('keeps the restored station when a route silently preselects another one', () => {
    const s1 = makeStation('st-1', 'Alpha')
    const s2 = makeStation('st-2', 'Beta')
    window.sessionStorage.setItem(
      PLAYBACK_SESSION_STORAGE_KEY,
      JSON.stringify({ station: s1, playing: true }),
    )

    mountProvider()
    act(() => {
      latestPlayer.setCurrentStation(s2)
    })

    expect(latestPlayer.currentStation?.id).toBe(s1.id)
  })

  it('keeps the playing intent when autoplay is blocked and resumes on the first page click', async () => {
    const s1 = makeStation('st-1', 'Alpha')
    window.sessionStorage.setItem(
      PLAYBACK_SESSION_STORAGE_KEY,
      JSON.stringify({ station: s1, playing: true }),
    )
    const notAllowed = new Error('blocked')
    notAllowed.name = 'NotAllowedError'
    playSpy.mockRejectedValueOnce(notAllowed)

    mountProvider()
    await act(async () => {
      await Promise.resolve()
    })

    expect(latestPlayer.currentStation?.id).toBe(s1.id)
    expect(latestPlayer.isBuffering).toBe(false)
    expect(readPlaybackSession()?.playing).toBe(true)

    // A click on a control is left to that control, so a Play button doesn't toggle twice.
    const button = document.createElement('button')
    document.body.appendChild(button)
    act(() => {
      button.click()
    })
    expect(playSpy).toHaveBeenCalledTimes(1)
    button.remove()

    act(() => {
      document.body.click()
    })
    expect(playSpy).toHaveBeenCalledTimes(2)
    expect(latestPlayer.isBuffering).toBe(true)

    // Once playback starts again, further clicks do nothing.
    act(() => {
      document.body.click()
    })
    expect(playSpy).toHaveBeenCalledTimes(2)
  })

  it('ignores a corrupt session', () => {
    window.sessionStorage.setItem(PLAYBACK_SESSION_STORAGE_KEY, '{not json')

    mountProvider()

    expect(latestPlayer.currentStation).toBeNull()
    expect(playSpy).not.toHaveBeenCalled()
  })

  it('saves the current station and playing state, and clears it when the player closes', () => {
    const s1 = makeStation('st-1', 'Alpha')
    mountProvider()

    act(() => {
      latestPlayer.playStation(s1)
    })
    expect(readPlaybackSession()).toEqual({
      station: s1,
      playing: true,
      trail: [s1],
      offlineStationIds: [],
    })

    act(() => {
      latestPlayer.pause()
    })
    expect(readPlaybackSession()).toEqual({
      station: s1,
      playing: false,
      trail: [s1],
      offlineStationIds: [],
    })

    act(() => {
      latestPlayer.closePlayer()
    })
    expect(readPlaybackSession()).toMatchObject({ station: null, playing: false, trail: [s1] })
  })
})
