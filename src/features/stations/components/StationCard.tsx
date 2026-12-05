import { Link } from '@tanstack/react-router'
import { Check, Heart, Play, Share2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { SITE_URL } from '@/config/meta'
import type { Station } from '@/domain/station'
import { useFavorites } from '@/features/favorites/useFavorites'
import { StationAvatar } from '@/features/stations/components/StationAvatar'

type StationCardProps = {
  station: Station
  onSelect: (station: Station) => void
}

export function StationCard({ station, onSelect }: StationCardProps) {
  const { isFavorite, toggleFavorite } = useFavorites()
  const [copied, setCopied] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isPlayable = Boolean(station.streamUrl)
  const favorited = isFavorite(station.id)
  const meta = [station.country, station.tags.slice(0, 2).join(', ')].filter(Boolean).join(' — ')

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const handleShare = async () => {
    const url = `${SITE_URL}/stations/${station.id}`
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: station.name, url })
        return
      } catch {
        // User cancelled or share unavailable — fall back to copy
      }
    }
    try {
      await navigator.clipboard?.writeText(url)
      setCopied(true)
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 2000)
    } catch {
      // Clipboard API unavailable or denied — fail silently
    }
  }

  return (
    <li className="group relative flex flex-col rounded-lg border border-border bg-surface shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-fg/40 hover:bg-surface-2 hover:shadow-md has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-fg has-[a:focus-visible]:ring-offset-2 has-[a:focus-visible]:ring-offset-bg">
      <div className="relative">
        <StationAvatar
          stationId={station.id}
          stationName={station.name}
          logoUrl={station.logoUrl}
        />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1 p-3">
        <h3
          className="truncate font-mono text-sm font-semibold tracking-tight text-fg sm:text-base"
          title={station.name}
        >
          <Link
            to="/stations/$stationId"
            params={{ stationId: station.id }}
            className="underline-offset-4 after:absolute after:inset-0 after:z-10 after:content-[''] group-hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {station.name}
          </Link>
        </h3>

        {meta && (
          <p className="truncate text-sm leading-snug text-fg-muted" title={meta}>
            {meta}
          </p>
        )}

        <div className="relative z-20 mt-2 flex items-center justify-between gap-2">
          {isPlayable ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onSelect(station)
              }}
              aria-label={`Play ${station.name}`}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-border bg-fg text-bg shadow-sm transition-all duration-200 hover:scale-105 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-surface-2 sm:h-9 sm:w-9"
            >
              <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" aria-hidden="true" />
            </button>
          ) : (
            <span className="inline-flex items-center rounded-full border border-border bg-surface-2 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-fg-muted">
              Offline
            </span>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                void handleShare()
              }}
              aria-label={`Share ${station.name}`}
              aria-live="polite"
              title={copied ? 'Link copied' : 'Share station'}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-fg-muted shadow-sm transition-all duration-200 hover:scale-105 hover:border-fg hover:text-fg active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-surface-2 sm:h-8 sm:w-8"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                toggleFavorite(station)
              }}
              aria-label={
                favorited
                  ? `Remove ${station.name} from favorites`
                  : `Add ${station.name} to favorites`
              }
              aria-pressed={favorited}
              title={favorited ? 'Remove from favorites' : 'Add to favorites'}
              className={`flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border shadow-sm transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-surface-2 sm:h-8 sm:w-8 ${
                favorited
                  ? 'border-fg/40 bg-surface text-fg'
                  : 'border-border bg-surface text-fg-muted hover:border-fg hover:text-fg'
              }`}
            >
              <Heart
                className="h-3.5 w-3.5"
                fill={favorited ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>
      </div>
    </li>
  )
}
