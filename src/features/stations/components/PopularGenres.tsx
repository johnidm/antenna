import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  Droplet,
  Feather,
  Flame,
  Guitar,
  Headphones,
  Heart,
  Mic2,
  Music2,
  Music3,
  Newspaper,
  PartyPopper,
  Piano,
  Rewind,
  MessageCircle as Talk,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'

type Genre = {
  label: string
  tag: string
  icon: LucideIcon
}

export const GENRES: Genre[] = [
  { label: 'Pop', tag: 'pop', icon: Mic2 },
  { label: 'News', tag: 'news', icon: Newspaper },
  { label: 'Rock', tag: 'rock', icon: Guitar },
  { label: 'Talk', tag: 'talk', icon: Talk },
  { label: 'Classical', tag: 'classical', icon: Piano },
  { label: 'Dance', tag: 'dance', icon: PartyPopper },
  { label: 'Jazz', tag: 'jazz', icon: Music2 },
  { label: '80s', tag: '80s', icon: Disc3 },
  { label: 'Electronic', tag: 'electronic', icon: Zap },
  { label: '90s', tag: '90s', icon: Rewind },
  { label: 'Country', tag: 'country', icon: Music3 },
  { label: 'Soul', tag: 'soul', icon: Heart },
  { label: 'Metal', tag: 'metal', icon: Flame },
  { label: 'Indie', tag: 'indie', icon: Feather },
  { label: 'Blues', tag: 'blues', icon: Droplet },
  { label: 'Hip-Hop', tag: 'hiphop', icon: Headphones },
]

type PopularGenresProps = {
  activeTag: string | null
}

const arrowButtonClassName =
  'inline-flex h-[30px] w-[30px] shrink-0 cursor-pointer items-center justify-center rounded-lg border border-black bg-black text-white transition-opacity hover:opacity-85 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:opacity-30'

export function PopularGenres({ activeTag }: PopularGenresProps) {
  const listRef = useRef<HTMLUListElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const updateScrollState = useCallback(() => {
    const el = listRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 0)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
  }, [])

  const scrollByDirection = (direction: 1 | -1) => {
    const el = listRef.current
    if (!el) return
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: 'smooth' })
  }

  useEffect(() => {
    updateScrollState()
  }, [updateScrollState])

  return (
    <nav aria-label="Popular genres" className="mb-5 sm:mb-6">
      <p className="mb-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
        Popular Genres
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => scrollByDirection(-1)}
          disabled={!canScrollLeft}
          aria-label="Scroll genres left"
          className={arrowButtonClassName}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>

        <ul
          ref={listRef}
          onScroll={updateScrollState}
          className="flex flex-1 gap-2 overflow-x-auto scroll-smooth [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {GENRES.map((genre) => {
            const isActive = activeTag === genre.tag
            const Icon = genre.icon

            return (
              <li key={genre.tag} className="shrink-0">
                <Link
                  to="/"
                  search={isActive ? {} : { tag: genre.tag }}
                  aria-pressed={isActive}
                  className={`inline-flex items-center rounded-lg border px-3.5 py-1.5 transition-colors ${
                    isActive
                      ? 'border-fg bg-fg'
                      : 'border-border bg-surface hover:border-fg/40 hover:bg-surface-2'
                  }`}
                >
                  <span
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs ${
                      isActive ? 'text-bg' : 'text-fg'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {genre.label}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>

        <button
          type="button"
          onClick={() => scrollByDirection(1)}
          disabled={!canScrollRight}
          aria-label="Scroll genres right"
          className={arrowButtonClassName}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  )
}
