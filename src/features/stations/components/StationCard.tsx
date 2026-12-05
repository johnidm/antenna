import { Link } from '@tanstack/react-router'
import { Check, Heart, Loader2, Pause, Play, RotateCw, Share2, WifiOff } from 'lucide-react'
import type { Station } from '@/domain/station'
import { useFavorites } from '@/features/favorites/useFavorites'
import { useStationStreamStatus } from '@/features/player/hooks/useStreamStatus'
import { StationAvatar } from '@/features/stations/components/StationAvatar'
import { useShareStation } from '@/features/stations/useShareStation'

type StationCardProps = {
  station: Station
  onSelect: (station: Station) => void
}

export function StationCard({ station, onSelect }: StationCardProps) {
  const { isFavorite, toggleFavorite } = useFavorites()
  const { copied, share } = useShareStation()
  const isPlayable = Boolean(station.streamUrl)
  const { status } = useStationStreamStatus(station.id, isPlayable)
  const isOnline = isPlayable && status === 'online'
  const isBuffering = isPlayable && status === 'buffering'
  const isDetectedOffline = isPlayable && status === 'offline'
  const isActivePlayback = isOnline || isBuffering
  const favorited = isFavorite(station.id)
  const meta = [station.country, station.tags.slice(0, 2).join(', ')].filter(Boolean).join(' — ')

  return (
    <li
      className={`group relative flex flex-col rounded-lg border bg-surface shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-fg/40 hover:bg-surface-2 hover:shadow-md has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-fg has-[a:focus-visible]:ring-offset-2 has-[a:focus-visible]:ring-offset-bg ${
        isOnline
          ? 'border-fg/60'
          : isDetectedOffline
            ? 'border-border opacity-80 hover:opacity-100'
            : 'border-border'
      }`}
    >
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
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onSelect(station)
                }}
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
                className={`group/play flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border shadow-sm transition-all duration-200 hover:scale-105 hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-surface-2 sm:h-9 sm:w-9 ${
                  isDetectedOffline
                    ? 'border-border bg-surface-2 text-fg hover:border-fg'
                    : 'border-border bg-fg text-bg'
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
              {isOnline && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-fg/30 bg-surface-2 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-fg">
                  <span className="live-dot h-1.5 w-1.5 rounded-full bg-fg" aria-hidden="true" />
                  Online
                </span>
              )}
              {isBuffering && (
                <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-widest text-fg-muted">
                  Buffering
                </span>
              )}
              {isDetectedOffline && (
                <span className="inline-flex items-center gap-1 rounded-full border border-border bg-surface-2 px-2 py-0.5 font-mono text-[10px] uppercase tracking-widest text-fg-muted">
                  <WifiOff className="h-2.5 w-2.5" aria-hidden="true" />
                  Offline
                </span>
              )}
            </div>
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
                void share(station)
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
