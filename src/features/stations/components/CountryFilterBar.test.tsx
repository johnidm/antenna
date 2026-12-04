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
          onSelectCountry={onSelectCountry}
          onSelectFavorites={onSelectFavorites}
        />,
      )
    })

    const pills = Array.from(container.querySelectorAll('button.tag-pill'))
    expect(pills.map((btn) => btn.textContent?.trim())).toEqual([
      'Favorites',
      'Recommendation',
      'Brazil',
      'France',
    ])
    expect(pills[0]?.getAttribute('aria-pressed')).toBe('false')
    expect(pills[1]?.getAttribute('aria-pressed')).toBe('true')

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
          onSelectCountry={onSelectCountry}
          onSelectFavorites={onSelectFavorites}
        />,
      )
    })

    const activePills = Array.from(container.querySelectorAll('button.tag-pill'))
    expect(activePills[0]?.getAttribute('aria-pressed')).toBe('true')
    expect(activePills[0]?.className).toContain('tag-pill--active')
    expect(activePills[1]?.getAttribute('aria-pressed')).toBe('false')

    act(() => {
      ;(activePills[1] as HTMLButtonElement).click()
      ;(activePills[2] as HTMLButtonElement).click()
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
          onSelectCountry={vi.fn()}
          onSelectFavorites={vi.fn()}
        />,
      )
    })

    const pills = Array.from(container.querySelectorAll('button.tag-pill'))
    expect(pills.map((btn) => btn.textContent?.trim())).toEqual(['Favorites', 'Recommendation'])
    expect(pills[0]?.getAttribute('aria-pressed')).toBe('true')
  })
})
