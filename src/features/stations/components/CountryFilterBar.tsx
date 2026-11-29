import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

type CountryFilterBarProps = {
  countries: string[]
  activeCountry: string | null
  onSelectCountry: (country: string | null) => void
}

export function CountryFilterBar({
  countries,
  activeCountry,
  onSelectCountry,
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
    if (countries.length === 0) return
    updateScrollButtons()
    const el = scrollRef.current
    if (!el) return

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateScrollButtons)
      observer.observe(el)
      return () => observer.disconnect()
    }

    window.addEventListener('resize', updateScrollButtons)
    return () => window.removeEventListener('resize', updateScrollButtons)
  }, [countries.length, updateScrollButtons])

  if (countries.length === 0) return null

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
            onClick={() => onSelectCountry(null)}
            aria-pressed={activeCountry === null}
            className={`tag-pill shrink-0 ${
              activeCountry === null ? 'tag-pill--active' : 'tag-pill--idle'
            }`}
          >
            Recommendation
          </button>
          {countries.map((country) => {
            const isSelected = activeCountry === country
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
