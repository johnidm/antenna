// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    search,
    children,
    ...rest
  }: {
    to: string
    params?: Record<string, string>
    search?: Record<string, unknown>
    children?: ReactNode
    [key: string]: unknown
  }) => {
    let href = to
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        href = href.replace(`$${key}`, encodeURIComponent(value))
      }
    }
    if (search) {
      const qs = new URLSearchParams()
      for (const [key, value] of Object.entries(search)) {
        if (value !== undefined) qs.set(key, String(value))
      }
      const suffix = qs.toString()
      if (suffix) href = `${href}?${suffix}`
    }
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    )
  },
  useMatch: () => undefined,
}))

const { fetchRandomStationMock } = vi.hoisted(() => ({
  fetchRandomStationMock: vi.fn(),
}))

vi.mock('@/functions/stations.functions', () => ({
  fetchStations: vi.fn(),
  fetchRandomStation: fetchRandomStationMock,
  fetchUserCountry: vi.fn().mockResolvedValue(null),
}))

vi.mock('@/functions/community.functions', () => ({
  submitStationReport: vi.fn().mockResolvedValue({
    ok: true,
    mode: 'github',
    issueNumber: 1,
    issueUrl: 'https://github.com/johnidm/antenna/issues/1',
  }),
  submitNewStation: vi.fn(),
  submitSuggestion: vi.fn(),
}))

import { CommunityDialogProvider } from '@/features/community/CommunityDialogContext'
import { FAVORITES_STORAGE_KEY } from '@/features/favorites/storage'
import { syncFavoritesFromStorage } from '@/features/favorites/store'
import { Player } from '@/features/player/components/Player'
import { PlayerProvider, usePlayer } from '@/features/player/PlayerContext'
import { resetStreamStatusStore } from '@/features/player/stream-status-store'

const sampleStation: Station = {
  id: 'st-1',
  name: 'Nova FM',
  slug: 'nova-fm',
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
  slug: 'radio-fip',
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
    if (typeof globalThis.ResizeObserver === 'undefined') {
      globalThis.ResizeObserver = class {
        observe() {}
        unobserve() {}
        disconnect() {}
      } as unknown as typeof ResizeObserver
    }
    fetchRandomStationMock.mockReset()
    window.localStorage.clear()
    window.sessionStorage.clear()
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
    window.sessionStorage.clear()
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
    expect(container.querySelector('a[href="/stations/nova-fm"]')?.textContent).toBe('NOVA FM')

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
    expect(container.querySelector('a[href="/stations/radio-fip"]')?.textContent).toBe('RADIO FIP')
    expect(playSpy).toHaveBeenCalledTimes(1)
  })

  it('announces the play button as Pause while the stream is still connecting', () => {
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
      playerApi?.playStation(sampleStation)
    })

    expect(playerApi?.status).toBe('buffering')
    expect(container.querySelector('.player-btn--primary')?.getAttribute('aria-label')).toBe(
      'Pause',
    )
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

    expect(container.querySelector('a[href="/stations/radio-fip"]')?.textContent).toBe('RADIO FIP')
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

  it('expands NowPlayingDeck with ICY artist/title, broadcast telemetry, Locate on Globe, and keyboard shortcuts', async () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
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
            streamInfo: {
              codec: 'MP3',
              bitrateKbps: 192,
              sampleRateHz: 44100,
              channels: 2,
              genre: 'Jazz',
              description: 'Late night jazz broadcasts.',
              icyName: 'Nova FM',
            },
            transient: false,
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

    // Volume slider exposes accessible aria-valuetext
    const sliders = container.querySelectorAll('input[aria-label="Volume"]')
    expect(sliders[0]?.getAttribute('aria-valuetext')).toBe('80%')

    // Keyboard shortcut 'e' expands the Now Playing Deck
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }))
    })

    const deck = container.querySelector('#now-playing-deck')
    expect(deck).not.toBeNull()
    expect(deck?.textContent).toContain('So What')
    expect(deck?.textContent).toContain('Miles Davis')
    expect(deck?.textContent).toContain('MP3')
    expect(deck?.textContent).toContain('192 kbps')
    expect(deck?.textContent).toContain('44.1 kHz')
    expect(deck?.textContent).toContain('Stereo')
    expect(deck?.textContent).toContain('Late night jazz broadcasts.')
    expect(deck?.querySelector('a[href="/globe?country=Brazil"]')).not.toBeNull()

    // Toggle visualizer Bars -> Wave
    const waveBtn = Array.from(deck?.querySelectorAll('button') ?? []).find(
      (btn) => btn.textContent?.trim() === 'Wave',
    ) as HTMLButtonElement | undefined
    expect(waveBtn).toBeDefined()
    act(() => {
      waveBtn?.click()
    })
    expect(waveBtn?.getAttribute('aria-pressed')).toBe('true')

    // Keyboard shortcut 'm' toggles mute and updates aria-valuetext
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
    })
    expect(
      container.querySelector('input[aria-label="Volume"]')?.getAttribute('aria-valuetext'),
    ).toBe('Muted')

    // Keyboard shortcuts are ignored when typing inside a text <input>
    const searchInput = document.createElement('input')
    document.body.appendChild(searchInput)
    act(() => {
      searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
    })
    expect(
      container.querySelector('input[aria-label="Volume"]')?.getAttribute('aria-valuetext'),
    ).toBe('Muted')
    searchInput.remove()

    // Single-key shortcuts still work when the native range volume slider has focus
    const rangeSlider = container.querySelector('input[aria-label="Volume"]') as HTMLInputElement
    act(() => {
      rangeSlider.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
    })
    expect(rangeSlider.getAttribute('aria-valuetext')).toBe('80%')

    // Escape closes the deck
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('#now-playing-deck')).toBeNull()
    expect(playSpy).toHaveBeenCalledTimes(1)
  })

  it('renders an Info icon toggle instead of mini visualizer bars and keeps it active while deck is expanded', () => {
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

    // Collapsed dock has no mini visualizer <canvas> and exposes the Info toggle button
    expect(container.querySelector('canvas')).toBeNull()

    const getInfoButton = () =>
      container.querySelector(
        'button[aria-label="Show station info"], button[aria-label="Hide station info"]',
      ) as HTMLButtonElement | null
    const getChevronButton = () =>
      container.querySelector(
        'button[aria-controls="now-playing-deck"][aria-label="Expand now playing details"], button[aria-controls="now-playing-deck"][aria-label="Collapse now playing details"]',
      ) as HTMLButtonElement | null

    const infoButton = getInfoButton()
    const chevronButton = getChevronButton()
    expect(infoButton).not.toBeNull()
    expect(chevronButton).not.toBeNull()
    expect(infoButton?.getAttribute('aria-label')).toBe('Show station info')
    expect(infoButton?.getAttribute('aria-expanded')).toBe('false')
    expect(infoButton?.getAttribute('aria-controls')).toBe('now-playing-deck')
    expect(infoButton?.classList.contains('player-btn--active')).toBe(false)
    expect(chevronButton?.getAttribute('aria-expanded')).toBe('false')

    // Clicking Info opens NowPlayingDeck, keeps Info visible & active, and renders the deck visualizer
    act(() => {
      infoButton?.click()
    })

    const deck = container.querySelector('#now-playing-deck')
    expect(deck).not.toBeNull()
    expect(deck?.querySelector('canvas')).not.toBeNull()
    expect(getInfoButton()?.getAttribute('aria-label')).toBe('Hide station info')
    expect(getInfoButton()?.getAttribute('aria-expanded')).toBe('true')
    expect(getInfoButton()?.classList.contains('player-btn--active')).toBe(true)
    expect(getChevronButton()?.getAttribute('aria-expanded')).toBe('true')

    // Clicking Info again collapses the deck and clears active state
    act(() => {
      getInfoButton()?.click()
    })

    expect(container.querySelector('#now-playing-deck')).toBeNull()
    expect(container.querySelector('canvas')).toBeNull()
    expect(getInfoButton()?.getAttribute('aria-label')).toBe('Show station info')
    expect(getInfoButton()?.getAttribute('aria-expanded')).toBe('false')
    expect(getInfoButton()?.classList.contains('player-btn--active')).toBe(false)
    expect(getChevronButton()?.getAttribute('aria-expanded')).toBe('false')
  })

  it('publishes --player-height CSS variable for the base dock while excluding the expanded deck', () => {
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

    // No active station -> --player-height is 0px
    expect(document.documentElement.style.getPropertyValue('--player-height')).toBe('0px')

    // Mock dock and expanded deck heights via getBoundingClientRect
    const rectSpy = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.firstElementChild?.getAttribute('aria-label') === 'Audio player') {
          const deckVisible = Boolean(this.querySelector('#now-playing-deck'))
          return {
            x: 0,
            y: 0,
            top: 0,
            left: 0,
            right: 1000,
            bottom: deckVisible ? 418 : 98,
            width: 1000,
            height: deckVisible ? 418 : 98,
            toJSON: () => ({}),
          } as DOMRect
        }
        if (this.firstElementChild?.id === 'now-playing-deck') {
          return {
            x: 0,
            y: 0,
            top: 0,
            left: 0,
            right: 1000,
            bottom: 320,
            width: 1000,
            height: 320,
            toJSON: () => ({}),
          } as DOMRect
        }
        return {
          x: 0,
          y: 0,
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          width: 0,
          height: 0,
          toJSON: () => ({}),
        } as DOMRect
      })

    act(() => {
      playerApi?.setCurrentStation(sampleStation)
    })
    expect(document.documentElement.style.getPropertyValue('--player-height')).toBe('98px')

    // Expanding NowPlayingDeck keeps --player-height anchored to the persistent bar height
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }))
    })
    expect(container.querySelector('#now-playing-deck')).not.toBeNull()
    expect(document.documentElement.style.getPropertyValue('--player-height')).toBe('98px')

    rectSpy.mockRestore()
  })

  it('opens the report dialog from NowPlayingDeck and disables player shortcuts while open', () => {
    let playerApi: ReturnType<typeof usePlayer> | undefined

    act(() => {
      root.render(
        <CommunityDialogProvider>
          <PlayerProvider>
            <PlayerController
              onReady={(api) => {
                playerApi = api
              }}
            />
            <Player />
          </PlayerProvider>
        </CommunityDialogProvider>,
      )
    })

    act(() => {
      playerApi?.setCurrentStation(sampleStation)
    })

    // Expand NowPlayingDeck
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }))
    })
    const deck = container.querySelector('#now-playing-deck')
    expect(deck).not.toBeNull()

    const reportBtn = Array.from(deck?.querySelectorAll('button') ?? []).find((b) =>
      b.textContent?.includes('Report issue'),
    )
    expect(reportBtn).toBeDefined()

    act(() => {
      reportBtn?.click()
    })

    expect(container.querySelector('[role="dialog"]')?.textContent).toContain('Report Nova FM')

    // Pressing 'm' or 'e' while report dialog is open must NOT toggle mute or collapse deck
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }))
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }))
    })
    expect(playerApi?.isMuted).toBe(false)
    expect(container.querySelector('#now-playing-deck')).not.toBeNull()

    // Pressing Escape closes the report dialog without closing NowPlayingDeck
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(container.querySelector('#now-playing-deck')).not.toBeNull()
  })

  it('closes the player from the close button and reopens it on the next play', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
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
    act(() => {
      audio.dispatchEvent(new Event('playing'))
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true }))
    })
    expect(playerApi?.isPlaying).toBe(true)
    expect(container.querySelector('#now-playing-deck')).not.toBeNull()

    pauseSpy.mockClear()
    act(() => {
      container.querySelector<HTMLButtonElement>('button[aria-label="Close player"]')?.click()
    })

    // The mounted element itself must be paused: once detached it would keep streaming
    expect(pauseSpy.mock.contexts).toContain(audio)
    expect(container.querySelector('audio')).toBeNull()
    expect(container.querySelector('section[aria-label="Audio player"]')).toBeNull()
    expect(document.documentElement.style.getPropertyValue('--player-height')).toBe('0px')
    expect(playerApi?.isPlaying).toBe(false)

    playSpy.mockClear()
    act(() => {
      playerApi?.playStation(sampleStation)
    })
    expect(playSpy).toHaveBeenCalledTimes(1)
    expect(container.querySelector('section[aria-label="Audio player"]')).not.toBeNull()
    expect(container.querySelector('#now-playing-deck')).toBeNull()
  })
})
