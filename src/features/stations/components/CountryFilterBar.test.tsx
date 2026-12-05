// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CountryFilterBar } from '@/features/stations/components/CountryFilterBar'

describe('CountryFilterBar', () => {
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

  it('renders Favorites before Recommendation and reflects active states', () => {
    const onSelectCountry = vi.fn()
    const onSelectFavorites = vi.fn()

    act(() => {
      root.render(
        <CountryFilterBar
          countries={['Brazil', 'France']}
          activeCountry={null}
          isFavoritesActive={false}
          isRecentActive={false}
          yourCountry={null}
          onSelectCountry={onSelectCountry}
          onSelectFavorites={onSelectFavorites}
          onSelectRecent={vi.fn()}
        />,
      )
    })

    const pills = Array.from(container.querySelectorAll('button.tag-pill'))
    expect(pills.map((btn) => btn.textContent?.trim())).toEqual([
      'Favorites',
      'Recent',
      'Recommendation',
      'Brazil',
      'France',
    ])
    expect(pills[0]?.getAttribute('aria-pressed')).toBe('false')
    expect(pills[1]?.getAttribute('aria-pressed')).toBe('false')
    expect(pills[2]?.getAttribute('aria-pressed')).toBe('true')

    act(() => {
      ;(pills[0] as HTMLButtonElement).click()
    })
    expect(onSelectFavorites).toHaveBeenCalledTimes(1)

    act(() => {
      root.render(
        <CountryFilterBar
          countries={['Brazil', 'France']}
          activeCountry={null}
          isFavoritesActive={true}
          isRecentActive={false}
          yourCountry={null}
          onSelectCountry={onSelectCountry}
          onSelectFavorites={onSelectFavorites}
          onSelectRecent={vi.fn()}
        />,
      )
    })

    const activePills = Array.from(container.querySelectorAll('button.tag-pill'))
    expect(activePills[0]?.getAttribute('aria-pressed')).toBe('true')
    expect(activePills[0]?.className).toContain('tag-pill--active')
    expect(activePills[2]?.getAttribute('aria-pressed')).toBe('false')

    act(() => {
      ;(activePills[2] as HTMLButtonElement).click()
      ;(activePills[3] as HTMLButtonElement).click()
    })
    expect(onSelectCountry).toHaveBeenNthCalledWith(1, null)
    expect(onSelectCountry).toHaveBeenNthCalledWith(2, 'Brazil')
  })

  it('still renders Favorites and Recommendation when countries list is empty', () => {
    act(() => {
      root.render(
        <CountryFilterBar
          countries={[]}
          activeCountry={null}
          isFavoritesActive={true}
          isRecentActive={false}
          yourCountry={null}
          onSelectCountry={vi.fn()}
          onSelectFavorites={vi.fn()}
          onSelectRecent={vi.fn()}
        />,
      )
    })

    const pills = Array.from(container.querySelectorAll('button.tag-pill'))
    expect(pills.map((btn) => btn.textContent?.trim())).toEqual([
      'Favorites',
      'Recent',
      'Recommendation',
    ])
    expect(pills[0]?.getAttribute('aria-pressed')).toBe('true')
  })

  it('renders Your Country pill right after Recommendation when provided, and reflects active state', () => {
    const onSelectCountry = vi.fn()

    act(() => {
      root.render(
        <CountryFilterBar
          countries={['Brazil', 'France']}
          activeCountry={null}
          isFavoritesActive={false}
          isRecentActive={false}
          yourCountry="Brazil"
          onSelectCountry={onSelectCountry}
          onSelectFavorites={vi.fn()}
          onSelectRecent={vi.fn()}
        />,
      )
    })

    const pills = Array.from(container.querySelectorAll('button.tag-pill'))
    expect(pills.map((btn) => btn.textContent?.trim())).toEqual([
      'Favorites',
      'Recent',
      'Recommendation',
      'Your Country',
      'Brazil',
      'France',
    ])
    expect(pills[3]?.getAttribute('aria-pressed')).toBe('false')

    act(() => {
      ;(pills[3] as HTMLButtonElement).click()
    })
    expect(onSelectCountry).toHaveBeenCalledWith('Brazil')

    act(() => {
      root.render(
        <CountryFilterBar
          countries={['Brazil', 'France']}
          activeCountry="Brazil"
          isFavoritesActive={false}
          isRecentActive={false}
          yourCountry="Brazil"
          onSelectCountry={onSelectCountry}
          onSelectFavorites={vi.fn()}
          onSelectRecent={vi.fn()}
        />,
      )
    })

    const activePills = Array.from(container.querySelectorAll('button.tag-pill'))
    expect(activePills[3]?.getAttribute('aria-pressed')).toBe('true')
    expect(activePills[3]?.className).toContain('tag-pill--active')
  })

  it('omits the Your Country pill when no country was detected', () => {
    act(() => {
      root.render(
        <CountryFilterBar
          countries={['Brazil']}
          activeCountry={null}
          isFavoritesActive={false}
          isRecentActive={false}
          yourCountry={null}
          onSelectCountry={vi.fn()}
          onSelectFavorites={vi.fn()}
          onSelectRecent={vi.fn()}
        />,
      )
    })

    const pills = Array.from(container.querySelectorAll('button.tag-pill'))
    expect(pills.map((btn) => btn.textContent?.trim())).toEqual([
      'Favorites',
      'Recent',
      'Recommendation',
      'Brazil',
    ])
  })
})
