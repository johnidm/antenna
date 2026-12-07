// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    search,
    children,
    ...rest
  }: {
    to: string
    search?: Record<string, unknown>
    children?: ReactNode
    [key: string]: unknown
  }) => {
    const params = new URLSearchParams()
    if (search) {
      for (const [key, value] of Object.entries(search)) {
        if (value !== undefined) params.set(key, String(value))
      }
    }
    const qs = params.toString()
    return (
      <a href={qs ? `${to}?${qs}` : to} {...rest}>
        {children}
      </a>
    )
  },
}))

import { POPULAR_GENRES } from '@/domain/genres'
import { PopularGenres } from '@/features/stations/components/PopularGenres'

function expectedHref(search: Record<string, string>): string {
  const qs = new URLSearchParams(search).toString()
  return qs ? `/?${qs}` : '/'
}

describe('PopularGenres', () => {
  let container: HTMLDivElement
  let root: Root
  const originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth')
  const originalScrollWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth')
  const originalOffsetLeft = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetLeft')
  const originalOffsetWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth')
  const originalScrollBy = HTMLElement.prototype.scrollBy
  const originalScrollTo = HTMLElement.prototype.scrollTo
  const originalResizeObserver = globalThis.ResizeObserver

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

    if (originalClientWidth) {
      Object.defineProperty(HTMLElement.prototype, 'clientWidth', originalClientWidth)
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'clientWidth')
    }
    if (originalScrollWidth) {
      Object.defineProperty(HTMLElement.prototype, 'scrollWidth', originalScrollWidth)
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'scrollWidth')
    }
    if (originalOffsetLeft) {
      Object.defineProperty(HTMLElement.prototype, 'offsetLeft', originalOffsetLeft)
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'offsetLeft')
    }
    if (originalOffsetWidth) {
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', originalOffsetWidth)
    } else {
      Reflect.deleteProperty(HTMLElement.prototype, 'offsetWidth')
    }
    HTMLElement.prototype.scrollBy = originalScrollBy
    HTMLElement.prototype.scrollTo = originalScrollTo
    globalThis.ResizeObserver = originalResizeObserver
  })

  it('renders a chip for every genre with the correct tag search target', () => {
    act(() => {
      root.render(<PopularGenres activeTag={null} />)
    })

    const links = Array.from(container.querySelectorAll('ul li a'))
    expect(links).toHaveLength(POPULAR_GENRES.length)

    for (const [index, genre] of POPULAR_GENRES.entries()) {
      const link = links[index] as HTMLAnchorElement
      expect(link.getAttribute('href')).toBe(expectedHref({ tag: genre.tag }))
      expect(link.textContent?.trim()).toBe(genre.label)
      expect(link.getAttribute('aria-pressed')).toBe('false')
    }
  })

  it('marks the chip matching activeTag as pressed and targets an empty search to clear it', () => {
    act(() => {
      root.render(<PopularGenres activeTag="rock" />)
    })

    const links = Array.from(container.querySelectorAll('ul li a')) as HTMLAnchorElement[]
    const rockLink = links.find((link) => link.textContent?.trim() === 'Rock')
    const popLink = links.find((link) => link.textContent?.trim() === 'Pop')

    expect(rockLink?.getAttribute('aria-pressed')).toBe('true')
    expect(rockLink?.getAttribute('href')).toBe('/')

    expect(popLink?.getAttribute('aria-pressed')).toBe('false')
    expect(popLink?.getAttribute('href')).toBe('/?tag=pop')
  })

  it('preserves activeCountry when toggling or switching genres and displays country context', () => {
    act(() => {
      root.render(<PopularGenres activeTag="rock" activeCountry="Brazil" />)
    })

    expect(container.textContent).toContain('Popular Genres')
    expect(container.textContent).toContain('Brazil')

    const links = Array.from(container.querySelectorAll('ul li a')) as HTMLAnchorElement[]
    const rockLink = links.find((link) => link.textContent?.trim() === 'Rock')
    const classicRockLink = links.find((link) => link.textContent?.trim() === 'Classic Rock')

    expect(rockLink?.getAttribute('aria-pressed')).toBe('true')
    expect(rockLink?.getAttribute('href')).toBe(expectedHref({ country: 'Brazil' }))

    expect(classicRockLink?.getAttribute('aria-pressed')).toBe('false')
    expect(classicRockLink?.getAttribute('href')).toBe(
      expectedHref({ country: 'Brazil', tag: 'classic rock' }),
    )
  })

  it('renders a removable fallback chip at the start of the rail for unlisted active tags', () => {
    act(() => {
      root.render(<PopularGenres activeTag="bossa nova" activeCountry="Brazil" />)
    })

    const links = Array.from(container.querySelectorAll('ul li a')) as HTMLAnchorElement[]
    expect(links).toHaveLength(POPULAR_GENRES.length + 1)

    const fallbackLink = links[0] as HTMLAnchorElement
    expect(fallbackLink.textContent?.trim()).toBe('#bossa nova')
    expect(fallbackLink.getAttribute('aria-pressed')).toBe('true')
    expect(fallbackLink.getAttribute('aria-label')).toBe('Clear tag filter bossa nova')
    expect(fallbackLink.getAttribute('href')).toBe(expectedHref({ country: 'Brazil' }))

    // Without activeCountry, clearing the unlisted tag returns to root
    act(() => {
      root.render(<PopularGenres activeTag="bossa nova" />)
    })
    const clearedFallback = container.querySelector('ul li a') as HTMLAnchorElement
    expect(clearedFallback.getAttribute('href')).toBe('/')
  })

  it('scrolls the genre list forward and backward via the arrow buttons', () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      value: 300,
    })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      value: 1000,
    })
    const scrollBySpy = vi.fn()
    HTMLElement.prototype.scrollBy = scrollBySpy

    act(() => {
      root.render(<PopularGenres activeTag={null} />)
    })

    const list = container.querySelector('ul') as HTMLUListElement
    const rightButton = container.querySelector(
      'button[aria-label="Scroll genres right"]',
    ) as HTMLButtonElement
    const leftButton = container.querySelector(
      'button[aria-label="Scroll genres left"]',
    ) as HTMLButtonElement

    // At the start of the list: nothing to scroll back to, more content ahead.
    expect(leftButton.disabled).toBe(true)
    expect(rightButton.disabled).toBe(false)

    act(() => {
      rightButton.click()
    })
    expect(scrollBySpy.mock.calls.at(-1)?.[0]).toMatchObject({ behavior: 'smooth' })
    expect(scrollBySpy.mock.calls.at(-1)?.[0].left).toBeGreaterThan(0)

    // Simulate the browser having scrolled forward, then re-derive arrow state.
    Object.defineProperty(list, 'scrollLeft', { configurable: true, value: 240 })
    act(() => {
      list.dispatchEvent(new Event('scroll'))
    })
    expect(leftButton.disabled).toBe(false)

    act(() => {
      leftButton.click()
    })
    expect(scrollBySpy.mock.calls.at(-1)?.[0].left).toBeLessThan(0)
  })

  it('recomputes scroll arrow state when the rail resizes', () => {
    let resizeCallback: ResizeObserverCallback | null = null
    const disconnectSpy = vi.fn()
    globalThis.ResizeObserver = class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        resizeCallback = cb
      }
      observe() {}
      unobserve() {}
      disconnect() {
        disconnectSpy()
      }
    } as unknown as typeof ResizeObserver

    let mockClientWidth = 1000
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      get: () => mockClientWidth,
    })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      value: 1000,
    })

    act(() => {
      root.render(<PopularGenres activeTag={null} />)
    })

    const rightButton = container.querySelector(
      'button[aria-label="Scroll genres right"]',
    ) as HTMLButtonElement
    expect(rightButton.disabled).toBe(true)

    // Narrow the container (e.g. expanding sidebar or shrinking viewport)
    mockClientWidth = 400
    act(() => {
      resizeCallback?.([], {} as ResizeObserver)
    })
    expect(rightButton.disabled).toBe(false)

    act(() => {
      root.unmount()
    })
    expect(disconnectSpy).toHaveBeenCalledTimes(1)
  })

  it('horizontally scrolls an off-screen active genre chip into view', () => {
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      value: 400,
    })
    Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
      configurable: true,
      value: 2400,
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetLeft', {
      configurable: true,
      value: 1200,
    })
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      value: 80,
    })
    const scrollToSpy = vi.fn()
    HTMLElement.prototype.scrollTo = scrollToSpy

    act(() => {
      root.render(<PopularGenres activeTag="punk" />)
    })

    expect(scrollToSpy).toHaveBeenCalledWith({
      left: 1040,
      behavior: 'smooth',
    })
  })
})
