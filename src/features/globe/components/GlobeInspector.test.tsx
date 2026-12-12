// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { buildGlobeCatalog } from '@/domain/geo'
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
    let resolved = to
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        resolved = resolved.replace(`$${k}`, v)
      }
    }
    const qs = new URLSearchParams()
    if (search) {
      for (const [k, v] of Object.entries(search)) {
        if (v !== undefined) qs.set(k, String(v))
      }
    }
    const suffix = qs.toString()
    return (
      <a href={suffix ? `${resolved}?${suffix}` : resolved} {...rest}>
        {children}
      </a>
    )
  },
}))

import { GlobeInspector } from '@/features/globe/components/GlobeInspector'

const CATALOG = buildGlobeCatalog([
  { name: 'The United States Of America', code: 'US', stationCount: 4529 },
  { name: 'Brazil', code: 'BR', stationCount: 780 },
  { name: 'Japan', code: 'JP', stationCount: 410 },
])

const SAMPLE_STATIONS: Station[] = [
  {
    id: 'st-br-1',
    name: 'Radio Paulista FM',
    slug: 'radio-paulista-fm',
    country: 'Brazil',
    countryCode: 'BR',
    language: 'portuguese',
    streamUrl: 'https://stream.example.com/paulista',
    homepageUrl: 'https://paulista.example.com',
    logoUrl: null,
    tags: ['mpb', 'jazz'],
  },
  {
    id: 'st-br-2',
    name: 'Bossa Nova Radio',
    slug: 'bossa-nova-radio',
    country: 'Brazil',
    countryCode: 'BR',
    language: 'portuguese',
    streamUrl: 'https://stream.example.com/bossa',
    homepageUrl: null,
    logoUrl: null,
    tags: ['bossa nova'],
  },
]

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('GlobeInspector', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.clear()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  it('lists countries in World mode, filters by name or ISO code, and selects a country', () => {
    const onSelectCountry = vi.fn()
    const onTuneRandom = vi.fn()

    act(() => {
      root.render(
        <GlobeInspector
          activeRegion="all"
          regionCountries={CATALOG.countries}
          selectedCountry={null}
          stations={[]}
          stationQuery=""
          loadingStations={false}
          loadingMore={false}
          hasMore={false}
          error={null}
          randomLoading={false}
          onStationQueryChange={vi.fn()}
          onSelectCountry={onSelectCountry}
          onClearCountry={vi.fn()}
          onResetRegion={vi.fn()}
          onSelectStation={vi.fn()}
          onTuneRandom={onTuneRandom}
          onLoadMore={vi.fn()}
          onRetry={vi.fn()}
        />,
      )
    })

    expect(container.textContent).toContain('Radio Globe')
    expect(container.querySelectorAll('ul li button')).toHaveLength(3)

    const input = container.querySelector(
      'input[aria-label="Filter countries on globe"]',
    ) as HTMLInputElement
    act(() => {
      setInputValue(input, 'jp')
    })

    const filteredButtons = container.querySelectorAll('ul li button')
    expect(filteredButtons).toHaveLength(1)
    expect(filteredButtons[0]?.textContent).toContain('Japan')

    act(() => {
      ;(filteredButtons[0] as HTMLButtonElement).click()
    })
    expect(onSelectCountry).toHaveBeenCalledWith(CATALOG.byCode.get('JP'))

    const tuneBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Tune random'),
    ) as HTMLButtonElement
    act(() => {
      tuneBtn.click()
    })
    expect(onTuneRandom).toHaveBeenCalledTimes(1)
  })

  it('renders selected country stations, triggers playback, load more, and back navigation', () => {
    const brazil = CATALOG.byCode.get('BR')
    expect(brazil).toBeDefined()
    if (!brazil) return

    const onSelectStation = vi.fn()
    const onClearCountry = vi.fn()
    const onLoadMore = vi.fn()
    const onTuneRandom = vi.fn()

    act(() => {
      root.render(
        <GlobeInspector
          activeRegion="all"
          regionCountries={CATALOG.countries}
          selectedCountry={brazil}
          stations={SAMPLE_STATIONS}
          stationQuery=""
          loadingStations={false}
          loadingMore={false}
          hasMore={true}
          error={null}
          randomLoading={false}
          onStationQueryChange={vi.fn()}
          onSelectCountry={vi.fn()}
          onClearCountry={onClearCountry}
          onResetRegion={vi.fn()}
          onSelectStation={onSelectStation}
          onTuneRandom={onTuneRandom}
          onLoadMore={onLoadMore}
          onRetry={vi.fn()}
        />,
      )
    })

    expect(container.textContent).toContain('Brazil')
    expect(container.textContent).toContain('Radio Paulista FM')
    expect(container.textContent).toContain('Bossa Nova Radio')

    const playBtn = container.querySelector(
      'button[aria-label="Play Radio Paulista FM"]',
    ) as HTMLButtonElement
    act(() => {
      playBtn.click()
    })
    expect(onSelectStation).toHaveBeenCalledWith(SAMPLE_STATIONS[0])

    const seeMoreBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('See more'),
    ) as HTMLButtonElement
    act(() => {
      seeMoreBtn.click()
    })
    expect(onLoadMore).toHaveBeenCalledTimes(1)

    const backBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('All countries'),
    ) as HTMLButtonElement
    act(() => {
      backBtn.click()
    })
    expect(onClearCountry).toHaveBeenCalledTimes(1)

    const explorerLink = Array.from(container.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Explorer'),
    ) as HTMLAnchorElement
    expect(explorerLink.getAttribute('href')).toBe('/?country=Brazil')
  })
})
