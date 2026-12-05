// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    children,
    ...rest
  }: {
    to: string
    params?: Record<string, string>
    children?: ReactNode
    [key: string]: unknown
  }) => {
    let href = to
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        href = href.replace(`$${key}`, encodeURIComponent(value))
      }
    }
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    )
  },
}))

const { fetchRandomStationMock } = vi.hoisted(() => ({
  fetchRandomStationMock: vi.fn(),
}))

vi.mock('@/server/functions/stations.fn', () => ({
  fetchStations: vi.fn(),
  fetchRandomStation: fetchRandomStationMock,
}))

import { syncFavoritesFromStorage } from '@/features/favorites/favoritesStore'
import { FAVORITES_STORAGE_KEY } from '@/features/favorites/storage'
import { Player } from '@/features/player/components/Player'
import { PlayerProvider, usePlayer } from '@/features/player/context/PlayerContext'
import { resetStreamStatusStore } from '@/features/player/streamStatusStore'

const sampleStation: Station = {
  id: 'st-1',
  name: 'Nova FM',
  country: 'Brazil',
  countryCode: 'BR',
  language: 'portuguese',
  streamUrl: 'https://stream.example.com/nova',
  homepageUrl: 'https://nova.example.com',
  logoUrl: 'https://nova.example.com/broken-logo.png',
  tags: ['jazz'],
}

const secondStation: Station = {
  id: 'st-2',
  name: 'Radio FIP',
  country: 'France',
  countryCode: 'FR',
  language: 'french',
  streamUrl: 'https://stream.example.com/fip',
  homepageUrl: null,
  logoUrl: null,
  tags: ['eclectic'],
}

function PlayerController({ onReady }: { onReady: (api: ReturnType<typeof usePlayer>) => void }) {
  onReady(usePlayer())
  return null
}

describe('Player UI behavior', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    fetchRandomStationMock.mockReset()
    window.localStorage.clear()
    syncFavoritesFromStorage()
    resetStreamStatusStore()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    window.localStorage.clear()
    syncFavoritesFromStorage()
    resetStreamStatusStore()
    vi.restoreAllMocks()
  })

  it('applies initial 0.8 volume on late <audio> mount and falls back when station logo fails', () => {
    let playerApi: ReturnType<typeof usePlayer> | undefined

    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerController
            onReady={(api) => {
              playerApi = api
            }}
          />
          <Player />
        </PlayerProvider>,
      )
    })

    // Initially no station -> no <audio> mounted
    expect(container.querySelector('audio')).toBeNull()

    // Select a station -> <audio> mounts and must immediately receive volume=0.8
    act(() => {
      playerApi?.setCurrentStation(sampleStation)
    })

    const audio = container.querySelector('audio') as HTMLAudioElement | null
    expect(audio).not.toBeNull()
    expect(audio?.volume).toBeCloseTo(0.8, 2)
    expect(container.querySelector('a[href="/stations/st-1"]')?.textContent).toBe('NOVA FM')

    // Broken logo fires error -> StationAvatar switches to monogram fallback "N"
    const img = container.querySelector('img')
    expect(img).not.toBeNull()
    act(() => {
      img?.dispatchEvent(new Event('error'))
    })
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('N')
  })

  it('starts playback on an already-preselected station and retries after a stream error via playStation', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    let playerApi: ReturnType<typeof usePlayer> | undefined

    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerController
            onReady={(api) => {
              playerApi = api
            }}
          />
          <Player />
        </PlayerProvider>,
      )
    })

    // Preselect station silently (matches initial load on `/`)
    act(() => {
      playerApi?.setCurrentStation(sampleStation)
    })
    expect(playSpy).not.toHaveBeenCalled()

    // Clicking the card play button on the already-preselected station must start playback
    act(() => {
      playerApi?.playStation(sampleStation)
    })
    expect(playSpy).toHaveBeenCalledTimes(1)

    const audio = container.querySelector('audio') as HTMLAudioElement

    // Simulate transient stream error, then retry via playStation
    act(() => {
      audio.dispatchEvent(new Event('error'))
    })
    expect(container.textContent).toContain('OFFLINE')
    expect(container.textContent).toContain('Stream offline · Stream unavailable')

    act(() => {
      playerApi?.playStation(sampleStation)
    })
    expect(playSpy).toHaveBeenCalledTimes(2)
  })

  it('starts playback immediately via playStation when no station was preselected', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    let playerApi: ReturnType<typeof usePlayer> | undefined

    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerController
            onReady={(api) => {
              playerApi = api
            }}
          />
          <Player />
        </PlayerProvider>,
      )
    })

    expect(container.querySelector('audio')).toBeNull()

    act(() => {
      playerApi?.playStation(sampleStation)
    })

    expect(container.querySelector('audio')).not.toBeNull()
    expect(playSpy).toHaveBeenCalledTimes(1)
  })

  it('toggles favorites in the player, persists to localStorage, and updates when switching stations', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    let playerApi: ReturnType<typeof usePlayer> | undefined

    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerController
            onReady={(api) => {
              playerApi = api
            }}
          />
          <Player />
        </PlayerProvider>,
      )
    })

    act(() => {
      playerApi?.setCurrentStation(sampleStation)
    })

    const getFavButton = () =>
      container.querySelector(
        'button[aria-label="Add to favorites"], button[aria-label="Remove from favorites"]',
      ) as HTMLButtonElement | null

    const favButton = getFavButton()
    expect(favButton).not.toBeNull()
    expect(favButton?.getAttribute('aria-pressed')).toBe('false')
    expect(favButton?.getAttribute('aria-label')).toBe('Add to favorites')

    // Mark station as favorite
    act(() => {
      favButton?.click()
    })

    expect(getFavButton()?.getAttribute('aria-pressed')).toBe('true')
    expect(getFavButton()?.getAttribute('aria-label')).toBe('Remove from favorites')
    expect(JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '[]')).toEqual([
      sampleStation,
    ])

    // Switching to another station updates favorite button state
    act(() => {
      playerApi?.setCurrentStation(secondStation)
    })
    expect(getFavButton()?.getAttribute('aria-pressed')).toBe('false')
    expect(getFavButton()?.getAttribute('aria-label')).toBe('Add to favorites')

    // Switching back reflects persisted favorite state
    act(() => {
      playerApi?.setCurrentStation(sampleStation)
    })
    expect(getFavButton()?.getAttribute('aria-pressed')).toBe('true')

    // Clicking again unfavorites the station
    act(() => {
      getFavButton()?.click()
    })
    expect(getFavButton()?.getAttribute('aria-pressed')).toBe('false')
    expect(JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '[]')).toEqual([])
  })

  it('tunes and immediately plays a random station from the Player Surprise me button', async () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    fetchRandomStationMock.mockResolvedValue({
      ok: true,
      station: secondStation,
    })

    let playerApi: ReturnType<typeof usePlayer> | undefined
    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerController
            onReady={(api) => {
              playerApi = api
            }}
          />
          <Player />
        </PlayerProvider>,
      )
    })

    act(() => {
      playerApi?.setQueue([sampleStation], {
        country: 'Brazil',
        hasMore: false,
        lastCursorId: sampleStation.id,
      })
      playerApi?.setCurrentStation(sampleStation)
    })

    const surpriseButton = container.querySelector(
      'button[aria-label="Surprise me (Brazil)"]',
    ) as HTMLButtonElement | null
    expect(surpriseButton).not.toBeNull()

    await act(async () => {
      surpriseButton?.click()
      await Promise.resolve()
    })

    expect(fetchRandomStationMock).toHaveBeenCalledWith({
      data: {
        country: 'Brazil',
        excludeId: 'st-1',
      },
    })
    expect(container.querySelector('a[href="/stations/st-2"]')?.textContent).toBe('RADIO FIP')
    expect(playSpy).toHaveBeenCalledTimes(1)
  })

  it('shows offline fallback bar with Retry, Next station, and Website actions on stream error', async () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const loadSpy = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    let playerApi: ReturnType<typeof usePlayer> | undefined

    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerController
            onReady={(api) => {
              playerApi = api
            }}
          />
          <Player />
        </PlayerProvider>,
      )
    })

    act(() => {
      playerApi?.setQueue([sampleStation, secondStation], {
        hasMore: false,
        lastCursorId: secondStation.id,
      })
      playerApi?.playStation(sampleStation)
    })

    const audio = container.querySelector('audio') as HTMLAudioElement
    act(() => {
      audio.dispatchEvent(new Event('error'))
    })

    const statusBanner = container.querySelector('[role="status"]')
    expect(statusBanner).not.toBeNull()
    expect(statusBanner?.textContent).toContain('Stream offline · Stream unavailable')
    expect(
      statusBanner?.querySelector('a[href="https://nova.example.com/"]')?.textContent,
    ).toContain('Website')

    // Click Retry button in fallback bar -> reloads & plays again
    const retryBtn = Array.from(statusBanner?.querySelectorAll('button') ?? []).find((btn) =>
      btn.textContent?.includes('Retry'),
    )
    expect(retryBtn).toBeDefined()
    act(() => {
      retryBtn?.click()
    })
    expect(loadSpy).toHaveBeenCalledTimes(1)
    expect(playSpy).toHaveBeenCalledTimes(2)

    // Fail again and click Next station in fallback bar -> advances to secondStation
    act(() => {
      audio.dispatchEvent(new Event('error'))
    })
    const nextBtn = Array.from(
      container.querySelector('[role="status"]')?.querySelectorAll('button') ?? [],
    ).find((btn) => btn.textContent?.includes('Next station'))
    expect(nextBtn).toBeDefined()

    await act(async () => {
      nextBtn?.click()
      await Promise.resolve()
    })

    expect(container.querySelector('a[href="/stations/st-2"]')?.textContent).toBe('RADIO FIP')
  })

  it('displays live ICY now-playing metadata while playing and falls back to country when paused', async () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: {
            stationId: 'st-1',
            supported: true,
            nowPlaying: {
              raw: 'Miles Davis - So What',
              artist: 'Miles Davis',
              title: 'So What',
            },
          },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    )

    let playerApi: ReturnType<typeof usePlayer> | undefined

    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerController
            onReady={(api) => {
              playerApi = api
            }}
          />
          <Player />
        </PlayerProvider>,
      )
    })

    act(() => {
      playerApi?.playStation(sampleStation)
    })

    const audio = container.querySelector('audio') as HTMLAudioElement
    await act(async () => {
      audio.dispatchEvent(new Event('playing'))
      await Promise.resolve()
      await Promise.resolve()
    })

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/radio/now-playing?stationId=st-1',
      expect.objectContaining({ method: 'GET' }),
    )
    expect(container.textContent).toContain('Miles Davis — So What')

    act(() => {
      audio.dispatchEvent(new Event('pause'))
    })

    expect(container.textContent).toContain('BRAZIL')
    expect(container.textContent).not.toContain('Miles Davis — So What')
  })
})
