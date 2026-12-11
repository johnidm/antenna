// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CountrySummary } from '@/domain/station'

const { routerState, invalidateMock, playRandomMock, playerState, installState, userCountryState } =
  vi.hoisted(() => ({
    routerState: {
      pathname: '/',
      search: {} as Record<string, unknown>,
      searchStr: '',
    },
    invalidateMock: vi.fn(),
    playRandomMock: vi.fn(),
    playerState: {
      randomLoading: false,
    },
    installState: {
      canInstall: false,
      promptInstall: vi.fn(),
    },
    userCountryState: {
      value: null as string | null,
    },
  }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    search,
    children,
    onClick,
    ...rest
  }: {
    to: string
    search?: Record<string, unknown>
    children?: ReactNode
    onClick?: React.MouseEventHandler<HTMLAnchorElement>
    [key: string]: unknown
  }) => {
    const params = new URLSearchParams()
    if (search) {
      for (const [key, value] of Object.entries(search)) {
        if (value !== undefined) params.set(key, String(value))
      }
    }
    const qs = params.toString()
    const href = qs ? `${to}?${qs}` : to
    return (
      <a
        href={href}
        onClick={(e) => {
          e.preventDefault()
          onClick?.(e)
        }}
        {...rest}
      >
        {children}
      </a>
    )
  },
  useRouter: () => ({
    invalidate: invalidateMock,
  }),
  useRouterState: ({
    select,
  }: {
    select: (state: {
      location: { pathname: string; search: Record<string, unknown>; searchStr: string }
    }) => unknown
  }) => select({ location: routerState }),
}))

vi.mock('@/features/player/PlayerContext', () => ({
  usePlayer: () => ({
    playRandom: playRandomMock,
    randomLoading: playerState.randomLoading,
  }),
}))

vi.mock('@/features/pwa/useInstallPrompt', () => ({
  useInstallPrompt: () => installState,
}))

vi.mock('@/hooks/useUserCountry', () => ({
  useUserCountry: () => userCountryState.value,
}))

import { Sidebar } from '@/components/layout/Sidebar'
import {
  SIDEBAR_STORAGE_KEY,
  SidebarProvider,
  useSidebar,
} from '@/components/layout/SidebarContext'

const SAMPLE_COUNTRIES: CountrySummary[] = [
  { name: 'The United States Of America', code: 'US', stationCount: 4529 },
  { name: 'Germany', code: 'DE', stationCount: 3308 },
  { name: 'The Russian Federation', code: 'RU', stationCount: 1935 },
  { name: 'France', code: 'FR', stationCount: 1837 },
  { name: 'Greece', code: 'GR', stationCount: 1557 },
  { name: 'China', code: 'CN', stationCount: 1523 },
  { name: 'Australia', code: 'AU', stationCount: 1423 },
  { name: 'Brazil', code: 'BR', stationCount: 980 },
  { name: 'Japan', code: 'JP', stationCount: 640 },
]

function mockViewport(isDesktop: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: isDesktop,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

function ToggleTrigger() {
  const { toggleSidebar } = useSidebar()
  return (
    <button type="button" data-testid="toggle-sidebar" onClick={toggleSidebar}>
      Toggle
    </button>
  )
}

describe('Sidebar', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.clear()
    routerState.pathname = '/'
    routerState.search = {}
    routerState.searchStr = ''
    invalidateMock.mockReset()
    playRandomMock.mockReset()
    playerState.randomLoading = false
    installState.canInstall = false
    installState.promptInstall.mockReset()
    userCountryState.value = null
    mockViewport(true)

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    document.body.style.overflow = ''
  })

  it('renders all three groups in order with separators, ISO badges, and Show more toggle', () => {
    installState.canInstall = true
    userCountryState.value = 'Brazil'

    act(() => {
      root.render(
        <SidebarProvider>
          <Sidebar countries={SAMPLE_COUNTRIES} />
        </SidebarProvider>,
      )
    })

    const aside = container.querySelector('#app-sidebar') as HTMLElement
    expect(aside).not.toBeNull()
    expect(aside.querySelectorAll('hr')).toHaveLength(2)

    const primaryItems = Array.from(
      aside.querySelectorAll(
        '[data-sidebar-group="primary"] a, [data-sidebar-group="primary"] button',
      ),
    )
    expect(primaryItems.map((el) => el.textContent?.trim())).toEqual(['Home', 'About', 'Install'])
    expect(primaryItems[0]?.getAttribute('aria-current')).toBe('page')

    const discoverItems = Array.from(
      aside.querySelectorAll(
        '[data-sidebar-group="discover"] a, [data-sidebar-group="discover"] button',
      ),
    )
    expect(discoverItems.map((el) => el.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      'Surprise Me',
      'Recommendations',
      'Globe',
      'Favorites',
      'Recently Played',
      'My CountryBR',
    ])

    const countryLinks = Array.from(aside.querySelectorAll('[data-sidebar-group="countries"] a'))
    // Header link (/countries) + top 7 countries
    expect(countryLinks).toHaveLength(8)
    expect(countryLinks[0]?.getAttribute('href')).toBe('/countries')
    expect(countryLinks[1]?.textContent).toContain('US')
    expect(countryLinks[1]?.textContent).toContain('The United States Of America')

    const expandButton = aside.querySelector(
      '[data-sidebar-group="countries"] button',
    ) as HTMLButtonElement
    expect(expandButton.textContent?.trim()).toBe('Show 2 more')

    act(() => {
      expandButton.click()
    })

    // All 9 countries now visible plus inline filter input
    expect(aside.querySelectorAll('[data-sidebar-group="countries"] a')).toHaveLength(10)
    const filterInput = aside.querySelector(
      'input[aria-label="Filter countries in menu"]',
    ) as HTMLInputElement
    expect(filterInput).not.toBeNull()

    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
      setter?.call(filterInput, 'jap')
      filterInput.dispatchEvent(new Event('input', { bubbles: true }))
    })

    const filteredLinks = Array.from(aside.querySelectorAll('[data-sidebar-group="countries"] a'))
    expect(filteredLinks).toHaveLength(2) // Countries header + Japan
    expect(filteredLinks[1]?.textContent).toContain('Japan')
  })

  it('pins an active country outside the top 7 when collapsed and scopes Surprise Me', () => {
    routerState.pathname = '/'
    routerState.search = { country: 'Japan' }
    routerState.searchStr = '?country=Japan'

    act(() => {
      root.render(
        <SidebarProvider>
          <Sidebar countries={SAMPLE_COUNTRIES} />
        </SidebarProvider>,
      )
    })

    const aside = container.querySelector('#app-sidebar') as HTMLElement
    const countryLinks = Array.from(aside.querySelectorAll('[data-sidebar-group="countries"] a'))
    expect(countryLinks).toHaveLength(8)
    // First country row right after Countries header is the pinned active country
    expect(countryLinks[1]?.textContent).toContain('Japan')
    expect(countryLinks[1]?.getAttribute('aria-current')).toBe('page')
    expect(countryLinks[1]?.getAttribute('href')).toBe('/')

    const surpriseBtn = Array.from(aside.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Surprise Me'),
    ) as HTMLButtonElement
    expect(surpriseBtn.title).toBe('Surprise me (Japan)')

    act(() => {
      surpriseBtn.click()
    })
    expect(playRandomMock).toHaveBeenCalledWith({ country: 'Japan', tag: undefined })
  })

  it('disables Surprise Me and marks it busy while a random station is loading', () => {
    playerState.randomLoading = true

    act(() => {
      root.render(
        <SidebarProvider>
          <Sidebar countries={SAMPLE_COUNTRIES} />
        </SidebarProvider>,
      )
    })

    const aside = container.querySelector('#app-sidebar') as HTMLElement
    const surpriseBtn = Array.from(aside.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Surprise'),
    ) as HTMLButtonElement

    expect(surpriseBtn.disabled).toBe(true)
    expect(surpriseBtn.getAttribute('aria-busy')).toBe('true')
  })

  it('scopes the Surprise Me title to a tag-only selection when no country is active', () => {
    routerState.pathname = '/'
    routerState.search = { tag: 'jazz' }
    routerState.searchStr = '?tag=jazz'

    act(() => {
      root.render(
        <SidebarProvider>
          <Sidebar countries={SAMPLE_COUNTRIES} />
        </SidebarProvider>,
      )
    })

    const aside = container.querySelector('#app-sidebar') as HTMLElement
    const surpriseBtn = Array.from(aside.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Surprise'),
    ) as HTMLButtonElement
    expect(surpriseBtn.title).toBe('Surprise me (#jazz)')

    act(() => {
      surpriseBtn.click()
    })
    expect(playRandomMock).toHaveBeenCalledWith({ country: undefined, tag: 'jazz' })
  })

  it('refreshes Recommendations when already on default home and invokes Install when clicked', () => {
    installState.canInstall = true
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})

    act(() => {
      root.render(
        <SidebarProvider>
          <Sidebar countries={SAMPLE_COUNTRIES} />
        </SidebarProvider>,
      )
    })

    const aside = container.querySelector('#app-sidebar') as HTMLElement
    const recommendationsLink = Array.from(aside.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Recommendations'),
    ) as HTMLAnchorElement
    const installButton = Array.from(aside.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Install'),
    ) as HTMLButtonElement

    act(() => {
      recommendationsLink.click()
      installButton.click()
    })

    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' })
    scrollTo.mockRestore()
    expect(invalidateMock).toHaveBeenCalledTimes(1)
    expect(installState.promptInstall).toHaveBeenCalledTimes(1)
  })

  it('toggles desktop collapsed mini-rail and persists preference to localStorage', () => {
    mockViewport(true)

    act(() => {
      root.render(
        <SidebarProvider>
          <ToggleTrigger />
          <Sidebar countries={SAMPLE_COUNTRIES} />
        </SidebarProvider>,
      )
    })

    const toggle = container.querySelector('[data-testid="toggle-sidebar"]') as HTMLButtonElement
    const aside = container.querySelector('#app-sidebar') as HTMLElement
    expect(aside.getAttribute('data-collapsed')).toBe('false')

    act(() => {
      toggle.click()
    })

    expect(aside.getAttribute('data-collapsed')).toBe('true')
    expect(window.localStorage.getItem(SIDEBAR_STORAGE_KEY)).toBe('1')
    expect(aside.querySelectorAll('.sidebar-mini-item').length).toBeGreaterThanOrEqual(6)
  })

  it('opens and closes the mobile slide-over drawer via toggle, backdrop, and Escape key', () => {
    mockViewport(false)

    act(() => {
      root.render(
        <SidebarProvider>
          <ToggleTrigger />
          <Sidebar countries={SAMPLE_COUNTRIES} />
        </SidebarProvider>,
      )
    })

    const toggle = container.querySelector('[data-testid="toggle-sidebar"]') as HTMLButtonElement
    expect(container.querySelector('[role="dialog"]')).toBeNull()

    act(() => {
      toggle.click()
    })

    expect(container.querySelector('[role="dialog"]')).not.toBeNull()
    expect(document.body.style.overflow).toBe('hidden')

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })

    expect(container.querySelector('[role="dialog"]')).toBeNull()
    expect(document.body.style.overflow).toBe('')

    act(() => {
      toggle.click()
    })

    const backdrop = container.querySelector('.sidebar-backdrop') as HTMLButtonElement
    act(() => {
      backdrop.click()
    })
    expect(container.querySelector('[role="dialog"]')).toBeNull()
  })

  it('marks Globe active in Discover in both expanded and collapsed mini-rail views', () => {
    routerState.pathname = '/globe'
    routerState.search = {}
    routerState.searchStr = ''

    act(() => {
      root.render(
        <SidebarProvider>
          <ToggleTrigger />
          <Sidebar countries={SAMPLE_COUNTRIES} />
        </SidebarProvider>,
      )
    })

    const aside = container.querySelector('#app-sidebar') as HTMLElement
    const globeLink = aside.querySelector('a[href="/globe"]') as HTMLAnchorElement
    expect(globeLink).not.toBeNull()
    expect(globeLink.textContent?.trim()).toBe('Globe')
    expect(globeLink.getAttribute('aria-current')).toBe('page')

    const toggle = container.querySelector('[data-testid="toggle-sidebar"]') as HTMLButtonElement
    act(() => {
      toggle.click()
    })

    const miniGlobeLink = aside.querySelector(
      '.sidebar-mini-item[href="/globe"]',
    ) as HTMLAnchorElement
    expect(miniGlobeLink).not.toBeNull()
    expect(miniGlobeLink.getAttribute('aria-current')).toBe('page')
  })
})
