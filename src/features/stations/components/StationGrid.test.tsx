// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'
import { StationGrid } from '@/features/stations/components/StationGrid'

const sampleStation: Station = {
  id: 'st-1',
  name: 'Nova FM',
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

  it('renders Favorite Stations heading, count, no pagination button, and no favorite buttons on cards', () => {
    act(() => {
      root.render(
        <StationGrid
          items={[sampleStation]}
          currentStationId={null}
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

    expect(container.querySelector('h2')?.textContent).toBe('Favorite Stations')
    expect(container.textContent).toContain('01 shown')
    expect(container.textContent).toContain('Nova FM')
    expect(container.textContent).not.toContain('See more')
    expect(
      container.querySelector(
        'button[aria-label="Add to favorites"], button[aria-label="Remove from favorites"]',
      ),
    ).toBeNull()
  })

  it('renders helpful empty states for Favorites with and without a search query', () => {
    act(() => {
      root.render(
        <StationGrid
          items={[]}
          currentStationId={null}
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

    expect(container.querySelector('h2')?.textContent).toBe('Favorite Stations')
    expect(container.textContent).toContain(
      'No favorite stations yet — tap the heart in the player to save one',
    )

    act(() => {
      root.render(
        <StationGrid
          items={[]}
          currentStationId={null}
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

    expect(container.querySelector('h2')?.textContent).toBe('Matching Favorites')
    expect(container.textContent).toContain('No favorite stations found for "ambient"')
  })
})
