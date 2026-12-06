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

import { GENRES, PopularGenres } from '@/features/stations/components/PopularGenres'

describe('PopularGenres', () => {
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
  })

  it('renders a chip for every genre with the correct tag search target', () => {
    act(() => {
      root.render(<PopularGenres activeTag={null} />)
    })

    const links = Array.from(container.querySelectorAll('ul li a'))
    expect(links).toHaveLength(GENRES.length)

    for (const [index, genre] of GENRES.entries()) {
      const link = links[index] as HTMLAnchorElement
      expect(link.getAttribute('href')).toBe(`/?tag=${genre.tag}`)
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

  it('scrolls the genre list forward and backward via the arrow buttons', () => {
    // jsdom has no real layout engine, so stub the measurements the
    // component reads to decide which arrow is enabled.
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
})
