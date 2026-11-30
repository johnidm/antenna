import { Link } from '@tanstack/react-router'
import { ExternalLink } from 'lucide-react'
import { type Station, toSafeHttpUrl } from '@/domain/station'
import { InlinePlayer } from '@/features/player/components/InlinePlayer'
import { StationAvatar } from '@/features/stations/components/StationAvatar'

type StationCardProps = {
  station: Station
  isActive: boolean
  onSelect: (station: Station) => void
}

export function StationCard({ station, isActive, onSelect }: StationCardProps) {
  const streamUrl = station.streamUrl
  const isPlayable = Boolean(streamUrl)
  const safeHomepageUrl = toSafeHttpUrl(station.homepageUrl)

  const handleSelect = () => {
    if (!isPlayable) return
    onSelect(station)
  }

  return (
    <li
      aria-current={isActive ? 'true' : undefined}
      className={`group relative flex flex-col overflow-hidden rounded-md border border-border bg-surface transition-colors ${
        isPlayable ? 'hover:border-fg/40 hover:bg-surface-2' : 'opacity-80'
      } ${isActive ? 'border-fg/60 bg-surface-2' : ''}`}
    >
      <button
        type="button"
        onClick={handleSelect}
        disabled={!isPlayable}
        aria-label={isPlayable ? `Play ${station.name}` : `${station.name} stream unavailable`}
        className={`relative block w-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
          isPlayable ? 'cursor-pointer' : 'cursor-not-allowed'
        }`}
      >
        <StationAvatar
          stationId={station.id}
          stationName={station.name}
          logoUrl={station.logoUrl}
        />
      </button>

      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3 sm:p-4">
        <h3
          className="truncate font-mono text-sm font-semibold tracking-tight text-fg sm:text-base"
          title={station.name}
        >
          <Link
            to="/stations/$stationId"
            params={{ stationId: station.id }}
            className="underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
          >
            {station.name}
          </Link>
        </h3>

        {(station.country || station.tags.length > 0) && (
          <p className="text-sm leading-snug text-fg-muted">
            {[station.country, station.tags.slice(0, 2).join(', ')].filter(Boolean).join(' — ')}
          </p>
        )}

        {(streamUrl || safeHomepageUrl) && (
          <div className="mt-auto flex items-center justify-between gap-2 pt-3">
            {streamUrl ? (
              <InlinePlayer src={streamUrl} />
            ) : (
              <span className="font-mono text-[10px] uppercase tracking-widest text-fg-muted">
                Offline
              </span>
            )}

            {safeHomepageUrl && (
              <a
                href={safeHomepageUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${station.name} homepage`}
                title="Open homepage"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-sm border border-border text-fg-muted transition-colors hover:border-fg hover:text-fg"
              >
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}
      </div>
    </li>
  )
}
