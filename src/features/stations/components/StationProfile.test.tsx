// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'
import { syncFavoritesFromStorage } from '@/features/favorites/favoritesStore'
import { FAVORITES_STORAGE_KEY } from '@/features/favorites/storage'
import { resetStreamStatusStore, setActiveStreamState } from '@/features/player/streamStatusStore'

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
    if (search && Object.keys(search).length > 0) {
      const qs = new URLSearchParams()
      for (const [key, value] of Object.entries(search)) {
        if (value !== undefined) qs.set(key, String(value))
      }
      const query = qs.toString()
      if (query) href = `${href}?${query}`
    }
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    )
  },
}))

import { StationProfile } from '@/features/stations/components/StationProfile'

const mainStation: Station = {
  id: 'st-1',
  name: 'Nova FM',
  country: 'Brazil',
  countryCode: 'BR',
  language: 'portuguese',
  streamUrl: 'https://stream.example.com/nova',
  homepageUrl: 'https://nova.example.com',
  logoUrl: null,
  tags: ['jazz', 'mpb'],
}

const relatedStation: Station = {
  id: 'st-2',
  name: 'Jazz Rio',
  country: 'Brazil',
  countryCode: 'BR',
  language: 'portuguese',
  streamUrl: 'https://stream.example.com/jazz-rio',
  homepageUrl: null,
  logoUrl: null,
  tags: ['jazz'],
}

describe('StationProfile', () => {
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
    resetStreamStatusStore()
    vi.restoreAllMocks()
  })

  it('renders metadata, discovery links, playback trigger, favorite toggle, clipboard share, and related stations', async () => {
    const onPlayStation = vi.fn()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })

    act(() => {
      root.render(
        <StationProfile
          station={mainStation}
          relatedStations={[relatedStation]}
          currentStationId={null}
          onPlayStation={onPlayStation}
        />,
      )
    })

    expect(container.querySelector('h1')?.textContent).toBe('Nova FM')
    expect(container.textContent).toContain('Brazil')
    expect(container.textContent).toContain('BR')
    expect(container.textContent).toContain('Portuguese')
    expect(container.textContent).toContain('stream.example.com')

    // Country and tag discovery links
    const links = Array.from(container.querySelectorAll('a'))
    expect(links.some((a) => a.getAttribute('href') === '/?country=Brazil')).toBe(true)
    expect(links.some((a) => a.getAttribute('href') === '/?tag=jazz')).toBe(true)
    expect(links.some((a) => a.getAttribute('href') === '/?tag=mpb')).toBe(true)
    expect(links.some((a) => a.getAttribute('href') === 'https://nova.example.com/')).toBe(true)

    // Listen live button
    const playButton = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Listen live'),
    )
    expect(playButton).toBeDefined()
    act(() => {
      playButton?.click()
    })
    expect(onPlayStation).toHaveBeenCalledWith(mainStation)

    // Favorite toggle button persists to localStorage
    const favButton = container.querySelector(
      'button[aria-label="Add to favorites"]',
    ) as HTMLButtonElement | null
    expect(favButton?.getAttribute('aria-pressed')).toBe('false')
    act(() => {
      favButton?.click()
    })
    expect(
      container
        .querySelector('button[aria-label="Remove from favorites"]')
        ?.getAttribute('aria-pressed'),
    ).toBe('true')
    expect(JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) ?? '[]')).toEqual([
      mainStation,
    ])

    // Copy link copies current URL and shows feedback
    const copyButton = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Copy link'),
    )
    await act(async () => {
      copyButton?.click()
      await Promise.resolve()
    })
    expect(writeText).toHaveBeenCalledWith('https://antenna.show/stations/st-1')
    expect(container.textContent).toContain('Copied')

    // Related stations section renders
    expect(container.textContent).toContain('Related Stations')
    expect(container.textContent).toContain('Jazz Rio')
  })

  it('disables playback for offline stations, drops unsafe homepage URLs, and hides empty related section', () => {
    const offlineStation: Station = {
      ...mainStation,
      id: 'st-offline',
      streamUrl: null,
      homepageUrl: 'javascript:alert(1)',
      tags: [],
    }

    act(() => {
      root.render(
        <StationProfile
          station={offlineStation}
          relatedStations={[]}
          currentStationId={null}
          onPlayStation={vi.fn()}
        />,
      )
    })

    const playButton = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Stream unavailable'),
    ) as HTMLButtonElement | undefined
    expect(playButton?.disabled).toBe(true)
    expect(container.textContent).not.toContain('Website')
    expect(container.textContent).not.toContain('Related Stations')
  })

  it('reflects real buffering, online, and session-offline states with retry and fallback guidance', () => {
    const onPlayStation = vi.fn()

    act(() => {
      root.render(
        <StationProfile
          station={mainStation}
          relatedStations={[relatedStation]}
          currentStationId={mainStation.id}
          onPlayStation={onPlayStation}
        />,
      )
    })

    act(() => {
      setActiveStreamState(mainStation.id, 'buffering')
    })
    expect(container.textContent).toContain('Buffering')
    expect(container.textContent).toContain('Connecting...')

    act(() => {
      setActiveStreamState(mainStation.id, 'online')
    })
    expect(container.textContent).toContain('Online · Now playing')
    const pauseButton = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Pause'),
    ) as HTMLButtonElement | undefined
    expect(pauseButton).toBeDefined()
    expect(pauseButton?.getAttribute('aria-pressed')).toBe('true')
    act(() => {
      pauseButton?.click()
    })
    expect(onPlayStation).toHaveBeenCalledWith(mainStation)

    act(() => {
      setActiveStreamState(mainStation.id, 'offline', 'timeout')
    })
    expect(container.textContent).toContain('Offline')
    expect(container.textContent).toContain('Stream offline (Connection timed out)')

    const retryButton = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Retry stream'),
    ) as HTMLButtonElement | undefined
    expect(retryButton).toBeDefined()
    expect(retryButton?.disabled).toBe(false)

    act(() => {
      retryButton?.click()
    })
    expect(onPlayStation).toHaveBeenCalledWith(mainStation)
  })
})
