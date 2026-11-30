import { Link } from '@tanstack/react-router'
import { Play } from 'lucide-react'
import type { Station } from '@/domain/station'
import { StationAvatar } from '@/features/stations/components/StationAvatar'

type StationCardProps = {
  station: Station
  onSelect: (station: Station) => void
}

export function StationCard({ station, onSelect }: StationCardProps) {
  const isPlayable = Boolean(station.streamUrl)

  return (
    <li className="group relative flex flex-col overflow-hidden rounded-md border border-border bg-surface transition-colors hover:border-fg/40 hover:bg-surface-2 has-[a:focus-visible]:ring-2 has-[a:focus-visible]:ring-fg has-[a:focus-visible]:ring-offset-2 has-[a:focus-visible]:ring-offset-bg">
      <StationAvatar stationId={station.id} stationName={station.name} logoUrl={station.logoUrl} />

      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3 sm:p-4">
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

        {(station.country || station.tags.length > 0) && (
          <p className="text-sm leading-snug text-fg-muted">
            {[station.country, station.tags.slice(0, 2).join(', ')].filter(Boolean).join(' — ')}
          </p>
        )}

        <div className="mt-auto flex items-center pt-3">
          {isPlayable ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                onSelect(station)
              }}
              aria-label={`Play ${station.name}`}
              className="group/play relative z-20 inline-flex cursor-pointer items-center gap-2 rounded-full pr-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-fg transition-colors group-hover/play:border-fg group-hover/play:bg-fg group-hover/play:text-bg">
                <Play className="h-3.5 w-3.5 translate-x-[1px]" aria-hidden="true" />
              </span>

              <span
                aria-hidden="true"
                className="font-mono text-[10px] uppercase tracking-widest text-fg-muted transition-colors group-hover/play:text-fg"
              >
                Play
              </span>
            </button>
          ) : (
            <span className="font-mono text-[10px] uppercase tracking-widest text-fg-muted">
              Offline
            </span>
          )}
        </div>
      </div>
    </li>
  )
}
