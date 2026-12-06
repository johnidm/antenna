import { Link } from '@tanstack/react-router'
import { Heart, Loader2, Pause, Play, RotateCw } from 'lucide-react'
import type { Station } from '@/domain/station'
import { useFavorites } from '@/features/favorites/useFavorites'
import { useStationStreamStatus } from '@/features/player/hooks/useStreamStatus'
import { StationAvatar } from '@/features/stations/components/StationAvatar'

type GlobeStationRowProps = {
  station: Station
  onSelect: (station: Station) => void
}

export function GlobeStationRow({ station, onSelect }: GlobeStationRowProps) {
  const { isFavorite, toggleFavorite } = useFavorites()
  const isPlayable = Boolean(station.streamUrl)
  const { status } = useStationStreamStatus(station.id, isPlayable)
  const isOnline = isPlayable && status === 'online'
  const isBuffering = isPlayable && status === 'buffering'
  const isDetectedOffline = isPlayable && status === 'offline'
  const isActivePlayback = isOnline || isBuffering
  const favorited = isFavorite(station.id)

  const metaParts: string[] = []
  if (station.language) {
    const trimmed = station.language.trim()
    if (trimmed) {
      metaParts.push(trimmed.charAt(0).toUpperCase() + trimmed.slice(1))
    }
  }
  if (station.tags.length > 0) {
    metaParts.push(station.tags.slice(0, 2).join(', '))
  }
  const meta = metaParts.join(' · ')

  return (
    <li
      className={`group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-surface-2 ${
        isOnline ? 'bg-surface-2/80' : ''
      } ${isDetectedOffline ? 'opacity-75 hover:opacity-100' : ''}`}
    >
      {isPlayable ? (
        <button
          type="button"
          onClick={() => onSelect(station)}
          aria-label={
            isActivePlayback
              ? `Pause ${station.name}`
              : isDetectedOffline
                ? `Retry ${station.name}`
                : `Play ${station.name}`
          }
          aria-pressed={isActivePlayback}
          title={
            isActivePlayback
              ? `Pause ${station.name}`
              : isDetectedOffline
                ? 'Retry stream'
                : `Play ${station.name}`
          }
          className={`group/play flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-all duration-150 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/40 ${
            isOnline
              ? 'border-fg bg-fg text-bg'
              : isDetectedOffline
                ? 'border-border bg-surface text-fg-muted hover:border-fg hover:text-fg'
                : 'border-border bg-surface text-fg hover:border-fg hover:bg-fg hover:text-bg'
          }`}
        >
          {isBuffering ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : isOnline ? (
            <>
              <span
                className="player-eq group-hover/play:hidden group-focus-visible/play:hidden"
                aria-hidden="true"
              >
                <span />
                <span />
                <span />
              </span>
              <Pause
                className="hidden h-3.5 w-3.5 fill-current group-hover/play:block group-focus-visible/play:block"
                aria-hidden="true"
              />
            </>
          ) : isDetectedOffline ? (
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" aria-hidden="true" />
          )}
        </button>
      ) : (
        <span
          title="Stream unavailable"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 font-mono text-[9px] uppercase text-fg-muted"
        >
          <span aria-hidden="true">Off</span>
          <span className="sr-only">Stream unavailable</span>
        </span>
      )}

      <div className="shrink-0">
        <StationAvatar
          stationId={station.id}
          stationName={station.name}
          logoUrl={station.logoUrl}
          variant="compact"
        />
      </div>

      <div className="min-w-0 flex-1">
        <Link
          to="/stations/$stationId"
          params={{ stationId: station.id }}
          title={station.name}
          className="block truncate font-mono text-sm font-semibold tracking-tight text-fg underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {station.name}
        </Link>
        {meta ? (
          <p className="mt-0.5 truncate text-xs text-fg-muted" title={meta}>
            {meta}
          </p>
        ) : (
          <p className="mt-0.5 font-mono text-[11px] text-fg-muted">Live stream</p>
        )}
      </div>

      <button
        type="button"
        onClick={() => toggleFavorite(station)}
        aria-label={
          favorited ? `Remove ${station.name} from favorites` : `Add ${station.name} to favorites`
        }
        aria-pressed={favorited}
        title={favorited ? 'Remove from favorites' : 'Add to favorites'}
        className={`flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/40 ${
          favorited
            ? 'border-fg/40 bg-surface text-fg'
            : 'border-transparent text-fg-muted hover:border-border hover:bg-surface hover:text-fg'
        }`}
      >
        <Heart
          className="h-3.5 w-3.5"
          fill={favorited ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
      </button>
    </li>
  )
}
