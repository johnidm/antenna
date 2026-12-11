import { Link } from '@tanstack/react-router'
import { Loader2, Pause, Play, RotateCw, Sparkles } from 'lucide-react'
import { CountryBadge } from '@/components/ui/CountryBadge'
import { POPULAR_GENRES } from '@/domain/genres'
import type { Station } from '@/domain/station'
import { useStationStreamStatus } from '@/features/player/hooks/useStreamStatus'
import { StationAvatar } from '@/features/stations/components/StationAvatar'

const MAX_GENRES = 2

/** Free-form tags also hold cities and networks, so show recognized genres when there are any. */
function getGenreLabels(tags: string[]): string[] {
  const genres = POPULAR_GENRES.filter((genre) => tags.includes(genre.tag)).map(
    (genre) => genre.label,
  )
  return (genres.length > 0 ? genres : [...new Set(tags)]).slice(0, MAX_GENRES)
}

type DailyDiscoveryBannerProps = {
  station: Station
  onSelect: (station: Station) => void
}

export function DailyDiscoveryBanner({ station, onSelect }: DailyDiscoveryBannerProps) {
  const { status } = useStationStreamStatus(station.id, Boolean(station.streamUrl))
  const isBuffering = status === 'buffering'
  const isActivePlayback = isBuffering || status === 'online'
  const isDetectedOffline = status === 'offline'
  const genres = getGenreLabels(station.tags)

  const actionLabel = isActivePlayback ? 'Pause' : isDetectedOffline ? 'Try again' : 'Listen now'
  const ActionIcon = isBuffering
    ? Loader2
    : isActivePlayback
      ? Pause
      : isDetectedOffline
        ? RotateCw
        : Play

  return (
    <section
      aria-labelledby="daily-discovery-title"
      className="mb-5 rounded-lg border border-border bg-surface-2 p-3 shadow-sm sm:mb-6 sm:px-5 sm:py-4"
    >
      <h2
        id="daily-discovery-title"
        className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted"
      >
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        Daily Discovery
      </h2>
      <p className="mt-1 text-sm leading-snug text-fg">
        Hi there! I've picked a radio station just for you. Give it a listen and enjoy today's
        musical discovery! 🎵
      </p>

      <div className="mt-3 flex items-center gap-3 sm:gap-4">
        <div className="shrink-0">
          <StationAvatar
            stationId={station.id}
            stationName={station.name}
            logoUrl={station.logoUrl}
            variant="compact"
          />
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="truncate font-mono text-lg font-bold leading-tight tracking-tight text-fg sm:text-xl">
            <Link
              to="/stations/$stationId"
              params={{ stationId: station.id }}
              title={station.name}
              className="rounded-sm underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {station.name}
            </Link>
          </h3>

          <div className="mt-1 flex min-w-0 items-center gap-2 text-sm text-fg-muted">
            {station.country && (
              <p className="flex min-w-0 items-center gap-1.5">
                <CountryBadge code={station.countryCode} />
                <span className="truncate">{station.country}</span>
              </p>
            )}

            {genres.length > 0 && (
              <ul aria-label="Genres" className="flex min-w-0 gap-1.5">
                {genres.map((genre) => (
                  <li
                    key={genre}
                    className="truncate rounded-full border border-border bg-surface px-2 py-0.5 font-mono text-xs"
                  >
                    {genre}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        {station.streamUrl && (
          <button
            type="button"
            onClick={() => onSelect(station)}
            aria-label={`${actionLabel}: ${station.name}`}
            title={actionLabel}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center gap-2.5 rounded-full border border-fg bg-fg font-mono text-sm font-semibold text-bg shadow-sm transition-opacity hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-surface-2 sm:w-auto sm:px-6"
          >
            <ActionIcon
              className={`h-4 w-4 ${isBuffering ? 'animate-spin' : isDetectedOffline ? '' : 'fill-current'}`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">{actionLabel}</span>
          </button>
        )}
      </div>
    </section>
  )
}
