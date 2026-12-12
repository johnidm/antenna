// @vitest-environment jsdom
import { act, type ComponentProps, type ReactNode } from 'react'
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

import { StationGrid } from '@/features/stations/components/StationGrid'

const sampleStation: Station = {
  id: 'st-1',
  name: 'Nova FM',
  slug: 'nova-fm',
  country: 'Brazil',
  countryCode: 'BR',
  language: 'portuguese',
  streamUrl: 'https://stream.example.com/nova',
  homepageUrl: 'https://nova.example.com',
  logoUrl: null,
  tags: ['jazz'],
}

describe('StationGrid favorites view', () => {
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

  it('renders favorites, no pagination button, and favorite button on cards', () => {
    act(() => {
      root.render(
        <StationGrid
          items={[sampleStation]}
          activeCountry={null}
          isFavoritesView={true}
          submittedQuery=""
          loading={false}
          loadingMore={false}
          hasMore={false}
          error={null}
          onSelectStation={vi.fn()}
          onRetry={vi.fn()}
          onLoadMore={vi.fn()}
        />,
      )
    })

    expect(container.textContent).toContain('Nova FM')
    expect(container.querySelector('a[href="/stations/nova-fm"]')?.textContent).toBe('Nova FM')
    expect(container.querySelector('audio')).toBeNull()
    expect(container.querySelector('a[href="https://nova.example.com/"]')).toBeNull()
    expect(container.querySelector('button[aria-label="Play Nova FM"]')).not.toBeNull()
    expect(container.textContent).not.toContain('See more')
    expect(
      container.querySelector(
        'button[aria-label="Add Nova FM to favorites"], button[aria-label="Remove Nova FM from favorites"]',
      ),
    ).not.toBeNull()
  })

  it('renders helpful empty states for Favorites with and without a search query', () => {
    act(() => {
      root.render(
        <StationGrid
          items={[]}
          activeCountry={null}
          isFavoritesView={true}
          submittedQuery=""
          loading={false}
          loadingMore={false}
          hasMore={false}
          error={null}
          onSelectStation={vi.fn()}
          onRetry={vi.fn()}
          onLoadMore={vi.fn()}
        />,
      )
    })

    expect(container.textContent).toContain(
      'No favorite stations yet — tap the heart in the player to save one',
    )

    act(() => {
      root.render(
        <StationGrid
          items={[]}
          activeCountry={null}
          isFavoritesView={true}
          submittedQuery="ambient"
          loading={false}
          loadingMore={false}
          hasMore={false}
          error={null}
          onSelectStation={vi.fn()}
          onRetry={vi.fn()}
          onLoadMore={vi.fn()}
        />,
      )
    })

    expect(container.textContent).toContain('No favorite stations found for "ambient"')
  })

  it('renders combined tag and country empty state when both filters are active', () => {
    act(() => {
      root.render(
        <StationGrid
          items={[]}
          activeCountry="Iceland"
          activeTag="techno"
          submittedQuery=""
          loading={false}
          loadingMore={false}
          hasMore={false}
          error={null}
          onSelectStation={vi.fn()}
          onRetry={vi.fn()}
          onLoadMore={vi.fn()}
        />,
      )
    })

    expect(container.textContent).toContain('No stations found with tag "techno" in Iceland')
  })
})

describe('StationGrid infinite scroll', () => {
  let container: HTMLDivElement
  let root: Root
  let triggerIntersection: ((isIntersecting: boolean) => void) | null
  const observe = vi.fn()

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    triggerIntersection = null
    observe.mockReset()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe = observe
        disconnect = vi.fn()
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          triggerIntersection = (isIntersecting) => callback([{ isIntersecting }])
        }
      },
    )
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.unstubAllGlobals()
  })

  const renderGrid = (overrides: Partial<ComponentProps<typeof StationGrid>> = {}) => {
    const onLoadMore = vi.fn()
    const onRetry = vi.fn()
    act(() => {
      root.render(
        <StationGrid
          items={[sampleStation]}
          activeCountry={null}
          submittedQuery=""
          loading={false}
          loadingMore={false}
          hasMore={true}
          error={null}
          onSelectStation={vi.fn()}
          onRetry={onRetry}
          onLoadMore={onLoadMore}
          infiniteScroll={true}
          {...overrides}
        />,
      )
    })
    return { onLoadMore, onRetry }
  }

  it('loads more when the end of the list comes into range, without a button', () => {
    const { onLoadMore } = renderGrid()

    expect(container.textContent).not.toContain('See more')
    act(() => triggerIntersection?.(false))
    expect(onLoadMore).not.toHaveBeenCalled()
    act(() => triggerIntersection?.(true))
    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it('re-observes when new stations arrive', () => {
    renderGrid()
    renderGrid({ items: [sampleStation, { ...sampleStation, id: 'st-2' }] })
    expect(observe).toHaveBeenCalledTimes(2)
  })

  it('does not observe while loading, after an error, or when there is nothing more', () => {
    renderGrid({ loadingMore: true })
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Loading...')
    renderGrid({ error: 'Failed to load stations' })
    renderGrid({ hasMore: false })
    expect(observe).not.toHaveBeenCalled()
  })

  it('shows Retry below the list when loading more fails', () => {
    const { onRetry } = renderGrid({ error: 'Failed to load stations' })
    const retry = Array.from(container.querySelectorAll('button')).find(
      (button) => button.textContent === 'Retry',
    )
    const list = container.querySelector('ul')
    if (!retry || !list) throw new Error('Expected the list and a Retry button')

    expect(list.compareDocumentPosition(retry)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    act(() => retry.click())
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('keeps the See more button when infinite scroll is off', () => {
    renderGrid({ infiniteScroll: false })
    expect(container.textContent).toContain('See more')
    expect(observe).not.toHaveBeenCalled()
  })
})
