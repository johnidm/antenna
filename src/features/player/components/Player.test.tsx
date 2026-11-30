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

vi.mock('@/server/functions/stations.fn', () => ({
  fetchStations: vi.fn(),
}))

import { syncFavoritesFromStorage } from '@/features/favorites/favoritesStore'
import { FAVORITES_STORAGE_KEY } from '@/features/favorites/storage'
import { InlinePlayer } from '@/features/player/components/InlinePlayer'
import { Player } from '@/features/player/components/Player'
import { PlayerProvider, usePlayer } from '@/features/player/context/PlayerContext'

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

function PlayerController({
  onReady,
}: {
  onReady: (setter: (station: Station | null) => void) => void
}) {
  const { setCurrentStation } = usePlayer()
  onReady(setCurrentStation)
  return null
}

describe('Player & InlinePlayer UI behavior', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.clear()
    syncFavoritesFromStorage()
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
    vi.restoreAllMocks()
  })

  it('applies initial 0.8 volume on late <audio> mount and falls back when station logo fails', () => {
    let setStation: ((station: Station | null) => void) | undefined

    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerController
            onReady={(setter) => {
              setStation = setter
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
      setStation?.(sampleStation)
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

  it('allows retrying InlinePlayer after a transient stream error', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)

    act(() => {
      root.render(<InlinePlayer src="https://stream.example.com/preview" />)
    })

    const audio = container.querySelector('audio') as HTMLAudioElement
    const button = container.querySelector('button') as HTMLButtonElement
    expect(button.disabled).toBe(false)

    // Simulate stream failure
    act(() => {
      audio.dispatchEvent(new Event('error'))
    })

    expect(button.disabled).toBe(false)
    expect(button.getAttribute('aria-label')).toBe('Retry preview')

    // Clicking retries playback
    act(() => {
      button.click()
    })

    expect(playSpy).toHaveBeenCalledTimes(1)
  })

  it('toggles favorites in the player, persists to localStorage, and updates when switching stations', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    let setStation: ((station: Station | null) => void) | undefined

    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerController
            onReady={(setter) => {
              setStation = setter
            }}
          />
          <Player />
        </PlayerProvider>,
      )
    })

    act(() => {
      setStation?.(sampleStation)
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
      setStation?.(secondStation)
    })
    expect(getFavButton()?.getAttribute('aria-pressed')).toBe('false')
    expect(getFavButton()?.getAttribute('aria-label')).toBe('Add to favorites')

    // Switching back reflects persisted favorite state
    act(() => {
      setStation?.(sampleStation)
    })
    expect(getFavButton()?.getAttribute('aria-pressed')).toBe('true')

    // Clicking again unfavorites the station
    act(() => {
      getFavButton()?.click()
    })
    expect(getFavButton()?.getAttribute('aria-pressed')).toBe('false')
    expect(JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '[]')).toEqual([])
  })
})
