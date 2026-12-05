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

import { syncFavoritesFromStorage } from '@/features/favorites/favoritesStore'
import { resetStreamStatusStore, setActiveStreamState } from '@/features/player/streamStatusStore'
import { StationCard } from '@/features/stations/components/StationCard'

const playableStation: Station = {
  id: 'st-1',
  name: 'Antenne Wiesbaden',
  country: 'Germany',
  countryCode: 'DE',
  language: 'german',
  streamUrl: 'https://stream.example.com/wiesbaden',
  homepageUrl: 'https://wiesbaden.example.com',
  logoUrl: null,
  tags: ['1980s', '80s'],
}

const offlineStation: Station = {
  ...playableStation,
  id: 'st-offline',
  name: 'Silent FM',
  streamUrl: null,
}

describe('StationCard', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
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
  })

  it('links the entire card to the station detail page without inline audio, external links, or playing visual effects', () => {
    const onSelect = vi.fn()

    act(() => {
      root.render(
        <ul>
          <StationCard station={playableStation} onSelect={onSelect} />
        </ul>,
      )
    })

    // No inline <audio> element, preview label, or equalizer animation
    expect(container.querySelector('audio')).toBeNull()
    expect(container.textContent).not.toContain('Preview')
    expect(container.querySelector('.animate-eq-bar')).toBeNull()

    // No external website link even when homepageUrl is set
    const links = Array.from(container.querySelectorAll('a'))
    expect(links).toHaveLength(1)
    expect(links[0]?.getAttribute('href')).toBe('/stations/st-1')
    expect(links[0]?.getAttribute('target')).toBeNull()
    expect(links[0]?.className).toContain('after:inset-0')

    // Play button is separate from the stretched link and only triggers onSelect
    const playButton = container.querySelector(
      'button[aria-label="Play Antenne Wiesbaden"]',
    ) as HTMLButtonElement | null
    expect(playButton).not.toBeNull()
    expect(playButton?.closest('a')).toBeNull()
    expect(playButton?.getAttribute('aria-pressed')).toBe('false')

    act(() => {
      playButton?.click()
    })
    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(onSelect).toHaveBeenCalledWith(playableStation)
  })

  it('keeps offline cards navigable to the detail page without a play button', () => {
    act(() => {
      root.render(
        <ul>
          <StationCard station={offlineStation} onSelect={vi.fn()} />
        </ul>,
      )
    })

    expect(container.querySelector('a[href="/stations/st-offline"]')?.textContent).toBe('Silent FM')
    expect(container.querySelector('button[aria-label^="Play "]')).toBeNull()
    expect(container.textContent).toContain('Offline')
  })

  it('toggles favorite state from the top-right button without triggering playback', () => {
    const onSelect = vi.fn()

    act(() => {
      root.render(
        <ul>
          <StationCard station={playableStation} onSelect={onSelect} />
        </ul>,
      )
    })

    const favButton = container.querySelector(
      'button[aria-label="Add Antenne Wiesbaden to favorites"]',
    ) as HTMLButtonElement | null
    expect(favButton).not.toBeNull()
    expect(favButton?.closest('a')).toBeNull()
    expect(favButton?.getAttribute('aria-pressed')).toBe('false')

    act(() => {
      favButton?.click()
    })

    expect(onSelect).not.toHaveBeenCalled()
    expect(favButton?.getAttribute('aria-pressed')).toBe('true')
    expect(favButton?.getAttribute('aria-label')).toBe('Remove Antenne Wiesbaden from favorites')
  })

  it('reflects live online, buffering, and session-detected offline states with retry action', () => {
    const onSelect = vi.fn()

    act(() => {
      root.render(
        <ul>
          <StationCard station={playableStation} onSelect={onSelect} />
        </ul>,
      )
    })

    act(() => {
      setActiveStreamState(playableStation.id, 'buffering')
    })
    expect(container.textContent).toContain('Buffering')
    const bufferingButton = container.querySelector(
      'button[aria-label="Pause Antenne Wiesbaden"]',
    ) as HTMLButtonElement | null
    expect(bufferingButton).not.toBeNull()
    expect(bufferingButton?.getAttribute('aria-pressed')).toBe('true')

    act(() => {
      setActiveStreamState(playableStation.id, 'online')
    })
    expect(container.textContent).toContain('Online')
    expect(container.querySelector('.player-eq')).not.toBeNull()
    const pauseButton = container.querySelector(
      'button[aria-label="Pause Antenne Wiesbaden"]',
    ) as HTMLButtonElement | null
    expect(pauseButton).not.toBeNull()
    expect(pauseButton?.getAttribute('aria-pressed')).toBe('true')
    act(() => {
      pauseButton?.click()
    })
    expect(onSelect).toHaveBeenCalledWith(playableStation)

    act(() => {
      setActiveStreamState(playableStation.id, 'offline', 'timeout')
    })
    expect(container.textContent).toContain('Offline')
    const retryButton = container.querySelector(
      'button[aria-label="Retry Antenne Wiesbaden"]',
    ) as HTMLButtonElement | null
    expect(retryButton).not.toBeNull()

    act(() => {
      retryButton?.click()
    })
    expect(onSelect).toHaveBeenCalledWith(playableStation)
  })
})
