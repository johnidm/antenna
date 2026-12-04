import { Link } from '@tanstack/react-router'
import { Heart, Play } from 'lucide-react'
import type { Station } from '@/domain/station'
import { useFavorites } from '@/features/favorites/useFavorites'
import { StationAvatar } from '@/features/stations/components/StationAvatar'

type StationCardProps = {
  station: Station
  onSelect: (station: Station) => void
}

export function StationCard({ station, onSelect }: StationCardProps) {
  const { isFavorite, toggleFavorite } = useFavorites()
  const isPlayable = Boolean(station.streamUrl)
  const favorited = isFavorite(station.id)
  const meta = [station.country, station.tags.slice(0, 2).join(', ')].filter(Boolean).join(' — ')

  return (
    <li className="group relative flex flex-col rounded-lg border border-border bg-surface shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-fg/40 hover:bg-surface-2 hover:shadow-md has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-fg has-[a:focus-visible]:ring-offset-2 has-[a:focus-visible]:ring-offset-bg">
      <div className="relative">
        <StationAvatar
          stationId={station.id}
          stationName={station.name}
          logoUrl={station.logoUrl}
        />

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation()
            toggleFavorite(station)
          }}
          aria-label={
            favorited ? `Remove ${station.name} from favorites` : `Add ${station.name} to favorites`
          }
          aria-pressed={favorited}
          title={favorited ? 'Remove from favorites' : 'Add to favorites'}
          className={`absolute top-2.5 right-2.5 z-20 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border shadow-sm backdrop-blur-xs transition-all duration-200 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-surface-2 ${
            favorited
              ? 'border-fg/40 bg-surface text-fg'
              : 'border-border bg-surface/90 text-fg-muted hover:border-fg hover:text-fg'
          }`}
        >
          <Heart
            className="h-3.5 w-3.5"
            fill={favorited ? 'currentColor' : 'none'}
            aria-hidden="true"
          />
        </button>

        {isPlayable ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onSelect(station)
            }}
            aria-label={`Play ${station.name}`}
            className="absolute right-2.5 bottom-2.5 z-20 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border bg-fg text-bg shadow-sm transition-all duration-200 hover:scale-105 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-surface-2"
          >
            <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" aria-hidden="true" />
          </button>
        ) : (
          <span className="absolute right-2.5 bottom-2.5 z-20 inline-flex items-center rounded-full border border-border bg-surface/90 px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-fg-muted backdrop-blur-xs">
            Offline
          </span>
        )}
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
      </div>
    </li>
  )
}
