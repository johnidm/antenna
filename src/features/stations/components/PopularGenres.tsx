import { Link } from '@tanstack/react-router'
import type { LucideIcon } from 'lucide-react'
import {
  AudioWaveform,
  CassetteTape,
  ChevronLeft,
  ChevronRight,
  Church,
  Clock,
  Cloud,
  Coffee,
  Cpu,
  Disc,
  Disc2,
  Disc3,
  DiscAlbum,
  Droplet,
  Drum,
  Feather,
  Flame,
  Globe,
  Guitar,
  Headphones,
  Heart,
  History,
  Megaphone,
  MessageCircle,
  Mic,
  Mic2,
  Moon,
  Music2,
  Music3,
  Music4,
  Newspaper,
  Orbit,
  PartyPopper,
  Piano,
  Rewind,
  Sliders,
  Sparkles,
  Sun,
  Tag,
  TreePalm,
  Trees,
  TrendingUp,
  Trophy,
  Turntable,
  Wind,
  X,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { POPULAR_GENRES, type PopularGenreTag } from '@/domain/genres'

const GENRE_ICONS: Record<PopularGenreTag, LucideIcon> = {
  pop: Mic2,
  news: Newspaper,
  rock: Guitar,
  talk: MessageCircle,
  classical: Piano,
  dance: PartyPopper,
  oldies: History,
  jazz: Music2,
  '80s': Disc3,
  'top 40': TrendingUp,
  electronic: Zap,
  '90s': Rewind,
  'classic rock': DiscAlbum,
  country: Music3,
  alternative: Sparkles,
  house: Sliders,
  folk: Trees,
  '70s': CassetteTape,
  soul: Heart,
  metal: Flame,
  indie: Feather,
  techno: Cpu,
  blues: Droplet,
  disco: Disc2,
  gospel: Church,
  chillout: Cloud,
  funk: AudioWaveform,
  sports: Trophy,
  latino: Sun,
  trance: Orbit,
  hiphop: Headphones,
  '60s': Clock,
  '2000s': Disc,
  'world music': Globe,
  ambient: Wind,
  salsa: Music4,
  rap: Mic,
  reggae: TreePalm,
  lounge: Coffee,
  rnb: Moon,
  edm: Turntable,
  reggaeton: Drum,
  punk: Megaphone,
}

type PopularGenresProps = {
  activeTag: string | null
  activeCountry?: string | null
}

const arrowButtonClassName =
  'inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-fg bg-fg text-bg transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:opacity-30 sm:h-[30px] sm:w-[30px]'

const chipBaseClassName =
  'inline-flex min-h-11 items-center rounded-lg border px-3.5 py-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-bg sm:min-h-0 sm:py-1.5'

function buildTagSearch(nextTag: string | null, activeCountry: string | null) {
  return {
    ...(activeCountry ? { country: activeCountry } : {}),
    ...(nextTag ? { tag: nextTag } : {}),
  }
}

export function PopularGenres({ activeTag, activeCountry = null }: PopularGenresProps) {
  const listRef = useRef<HTMLUListElement>(null)
  const activeChipRef = useRef<HTMLLIElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)

  const hasUnlistedActiveTag =
    activeTag !== null && !POPULAR_GENRES.some((genre) => genre.tag === activeTag)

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
    const el = listRef.current
    if (!el) return

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateScrollState)
      observer.observe(el)
      return () => observer.disconnect()
    }

    window.addEventListener('resize', updateScrollState)
    return () => window.removeEventListener('resize', updateScrollState)
  }, [updateScrollState])

  useEffect(() => {
    void hasUnlistedActiveTag
    updateScrollState()
  }, [hasUnlistedActiveTag, updateScrollState])

  useEffect(() => {
    if (!activeTag) return
    const list = listRef.current
    const chip = activeChipRef.current
    if (!list || !chip || list.clientWidth <= 0) return

    const chipLeft = chip.offsetLeft
    const chipRight = chipLeft + chip.offsetWidth
    const viewLeft = list.scrollLeft
    const viewRight = viewLeft + list.clientWidth

    if (chipLeft < viewLeft || chipRight > viewRight) {
      const targetLeft = Math.max(0, chipLeft - (list.clientWidth - chip.offsetWidth) / 2)
      list.scrollTo?.({ left: targetLeft, behavior: 'smooth' })
    }
  }, [activeTag])

  return (
    <nav aria-label="Popular genres" className="mb-5 sm:mb-6">
      <p className="mb-2.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
        Popular Genres
        {activeCountry && (
          <span className="normal-case tracking-normal text-fg-muted/80"> · {activeCountry}</span>
        )}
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

        <div className="relative min-w-0 flex-1">
          <ul
            ref={listRef}
            onScroll={updateScrollState}
            className="no-scrollbar relative flex gap-2 overflow-x-auto scroll-smooth py-0.5 [-ms-overflow-style:none]"
          >
            {hasUnlistedActiveTag && (
              <li key={`custom:${activeTag}`} ref={activeChipRef} className="shrink-0">
                <Link
                  to="/"
                  search={buildTagSearch(null, activeCountry)}
                  aria-pressed={true}
                  aria-label={`Clear tag filter ${activeTag}`}
                  className={`${chipBaseClassName} border-fg bg-fg`}
                >
                  <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono text-xs text-bg">
                    <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />#{activeTag}
                    <X className="h-3 w-3 shrink-0" aria-hidden="true" />
                  </span>
                </Link>
              </li>
            )}

            {POPULAR_GENRES.map((genre) => {
              const isActive = activeTag === genre.tag
              const Icon = GENRE_ICONS[genre.tag]

              return (
                <li key={genre.tag} ref={isActive ? activeChipRef : undefined} className="shrink-0">
                  <Link
                    to="/"
                    search={buildTagSearch(isActive ? null : genre.tag, activeCountry)}
                    aria-pressed={isActive}
                    className={`${chipBaseClassName} ${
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

          {canScrollLeft && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-6 bg-gradient-to-r from-bg to-transparent"
            />
          )}
          {canScrollRight && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-bg to-transparent"
            />
          )}
        </div>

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
