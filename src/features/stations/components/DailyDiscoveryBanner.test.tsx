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

import { resetStreamStatusStore, setActiveStreamState } from '@/features/player/stream-status-store'
import { DailyDiscoveryBanner } from '@/features/stations/components/DailyDiscoveryBanner'

const playableStation: Station = {
  id: 'st-1',
  name: 'Antenne Wiesbaden',
  slug: 'antenne-wiesbaden',
  country: 'Germany',
  countryCode: 'DE',
  language: 'german',
  streamUrl: 'https://stream.example.com/wiesbaden',
  homepageUrl: 'https://wiesbaden.example.com',
  logoUrl: null,
  tags: ['1980s', '80s'],
}

describe('DailyDiscoveryBanner', () => {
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
    resetStreamStatusStore()
  })

  function renderBanner(onSelect: (station: Station) => void = vi.fn()) {
    act(() => {
      root.render(<DailyDiscoveryBanner station={playableStation} onSelect={onSelect} />)
    })
  }

  it('shows the greeting, station name, country, genres and profile link', () => {
    renderBanner()

    expect(container.textContent).toContain("I've picked a radio station just for you.")
    expect(container.textContent).toContain('Germany')
    // Only recognized genres are listed ('1980s' is a free-form tag).
    expect(container.querySelector('ul')?.textContent).toBe('80s')
    const link = container.querySelector('a')
    expect(link?.getAttribute('href')).toBe('/stations/antenne-wiesbaden')
    expect(link?.textContent).toBe('Antenne Wiesbaden')
  })

  it('starts the station and reflects the live stream state', () => {
    const onSelect = vi.fn()
    renderBanner(onSelect)

    const button = container.querySelector('button')
    expect(button?.textContent).toBe('Listen now')
    act(() => button?.click())
    expect(onSelect).toHaveBeenCalledWith(playableStation)

    act(() => setActiveStreamState(playableStation.id, 'buffering'))
    expect(button?.textContent).toBe('Pause')
    expect(button?.querySelector('.animate-spin')).not.toBeNull()

    act(() => setActiveStreamState(playableStation.id, 'online'))
    expect(button?.textContent).toBe('Pause')
    expect(button?.querySelector('.animate-spin')).toBeNull()

    act(() => setActiveStreamState(playableStation.id, 'offline', 'error'))
    expect(button?.textContent).toBe('Try again')
  })
})
