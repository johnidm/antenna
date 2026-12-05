import {
  ChevronLeft,
  ChevronRight,
  Dices,
  Heart,
  History,
  Loader2,
  MapPin,
  Sparkles,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

type CountryFilterBarProps = {
  countries: string[]
  activeCountry: string | null
  activeTag?: string | null
  isFavoritesActive: boolean
  isRecentActive: boolean
  isRandomLoading?: boolean
  yourCountry: string | null
  onSelectCountry: (country: string | null) => void
  onSelectFavorites: () => void
  onSelectRecent: () => void
  onSurpriseMe: () => void
}

export function CountryFilterBar({
  countries,
  activeCountry,
  activeTag = null,
  isFavoritesActive,
  isRecentActive,
  isRandomLoading = false,
  yourCountry,
  onSelectCountry,
  onSelectFavorites,
  onSelectRecent,
  onSurpriseMe,
}: CountryFilterBarProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const updateScrollButtons = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }, [])

  const scrollNav = (dir: 'left' | 'right') => {
    const el = scrollRef.current
    if (!el) return
    el.scrollBy({ left: dir === 'left' ? -200 : 200, behavior: 'smooth' })
  }

  useEffect(() => {
    updateScrollButtons()
    const el = scrollRef.current
    if (!el) return

    const cleanups: Array<() => void> = []

    if (typeof ResizeObserver !== 'undefined') {
      const resizeObserver = new ResizeObserver(updateScrollButtons)
      resizeObserver.observe(el)
      cleanups.push(() => resizeObserver.disconnect())
    } else {
      window.addEventListener('resize', updateScrollButtons)
      cleanups.push(() => window.removeEventListener('resize', updateScrollButtons))
    }

    // Pill list changes can alter scrollWidth without resizing the box.
    if (typeof MutationObserver !== 'undefined') {
      const mutationObserver = new MutationObserver(updateScrollButtons)
      mutationObserver.observe(el, { childList: true, subtree: true })
      cleanups.push(() => mutationObserver.disconnect())
    }

    return () => {
      for (const cleanup of cleanups) cleanup()
    }
  }, [updateScrollButtons])

  const isRecommendationActive = !isFavoritesActive && !isRecentActive && activeCountry === null
  const isYourCountryActive = !isFavoritesActive && !isRecentActive && activeCountry === yourCountry
  const filterScope =
    !isFavoritesActive && !isRecentActive
      ? [activeCountry, activeTag ? `#${activeTag}` : null].filter(Boolean).join(' · ')
      : ''
  const surpriseTitle = filterScope ? `Surprise me (${filterScope})` : 'Surprise me'

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => scrollNav('left')}
        disabled={!canScrollLeft}
        aria-label="Scroll countries left"
        className="nav-arrow shrink-0"
      >
        <ChevronLeft className="h-5 w-5" aria-hidden="true" />
      </button>

      <div className="relative min-w-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={updateScrollButtons}
          className="country-scroll flex gap-1.5 overflow-x-auto py-0.5"
          style={{ scrollbarWidth: 'none' }}
        >
          <button
            type="button"
            onClick={onSelectFavorites}
            aria-pressed={isFavoritesActive}
            className={`tag-pill shrink-0 gap-1.5 ${
              isFavoritesActive ? 'tag-pill--active' : 'tag-pill--idle'
            }`}
          >
            <Heart
              className="h-3.5 w-3.5 shrink-0"
              fill={isFavoritesActive ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            Favorites
          </button>
          <button
            type="button"
            onClick={onSelectRecent}
            aria-pressed={isRecentActive}
            className={`tag-pill shrink-0 gap-1.5 ${
              isRecentActive ? 'tag-pill--active' : 'tag-pill--idle'
            }`}
          >
            <History className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Recent
          </button>
          <button
            type="button"
            onClick={() => onSelectCountry(null)}
            aria-pressed={isRecommendationActive}
            className={`tag-pill shrink-0 gap-1.5 ${
              isRecommendationActive ? 'tag-pill--active' : 'tag-pill--idle'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Recommendation
          </button>
          <button
            type="button"
            onClick={onSurpriseMe}
            disabled={isRandomLoading}
            aria-busy={isRandomLoading}
            title={surpriseTitle}
            className="tag-pill tag-pill--idle shrink-0 gap-1.5 disabled:cursor-wait disabled:opacity-60"
          >
            {isRandomLoading ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />
            ) : (
              <Dices className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            )}
            Surprise me
          </button>
          {yourCountry && (
            <button
              type="button"
              onClick={() => onSelectCountry(yourCountry)}
              aria-pressed={isYourCountryActive}
              className={`tag-pill shrink-0 gap-1.5 ${
                isYourCountryActive ? 'tag-pill--active' : 'tag-pill--idle'
              }`}
            >
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Your Country
            </button>
          )}
          {countries.map((country) => {
            const isSelected = !isFavoritesActive && !isRecentActive && activeCountry === country
            return (
              <button
                key={country}
                type="button"
                onClick={() => onSelectCountry(isSelected ? null : country)}
                aria-pressed={isSelected}
                className={`tag-pill shrink-0 ${
                  isSelected ? 'tag-pill--active' : 'tag-pill--idle'
                }`}
              >
                {country}
              </button>
            )
          })}
        </div>
        <div
          className={`pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-bg to-transparent transition-opacity duration-200 ${
            canScrollLeft ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div
          className={`pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-bg to-transparent transition-opacity duration-200 ${
            canScrollRight ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </div>

      <button
        type="button"
        onClick={() => scrollNav('right')}
        disabled={!canScrollRight}
        aria-label="Scroll countries right"
        className="nav-arrow shrink-0"
      >
        <ChevronRight className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  )
}
