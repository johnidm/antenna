import { ExternalLink } from 'lucide-react'
import { toSafeHttpUrl, type Station } from '@/domain/station'
import { InlinePlayer } from '@/features/player/components/InlinePlayer'
import { StationAvatar } from '@/features/stations/components/StationAvatar'

type StationCardProps = {
  station: Station
  isActive: boolean
  onSelect: (station: Station) => void
}

export function StationCard({ station, isActive, onSelect }: StationCardProps) {
  const isPlayable = Boolean(station.streamUrl)
  const safeHomepageUrl = toSafeHttpUrl(station.homepageUrl)

  const handleSelect = () => {
    if (!isPlayable) return
    onSelect(station)
  }

  return (
    <li
      onClick={handleSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          handleSelect()
        }
      }}
      role={isPlayable ? 'button' : undefined}
      tabIndex={isPlayable ? 0 : undefined}
      aria-pressed={isPlayable ? isActive : undefined}
      className={`group relative flex flex-col overflow-hidden rounded-md border border-border bg-surface transition-colors focus:outline-none ${
        isPlayable
          ? 'cursor-pointer hover:border-fg/40 hover:bg-surface-2 focus-visible:border-fg'
          : 'opacity-80'
      } ${isActive ? 'border-fg/60 bg-surface-2' : ''}`}
    >
      <StationAvatar
        stationId={station.id}
        stationName={station.name}
        logoUrl={station.logoUrl}
      />

      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3 sm:p-4">
        <h3
          className="truncate font-mono text-sm font-semibold tracking-tight text-fg sm:text-base"
          title={station.name}
        >
          {station.name}
        </h3>

        {(station.country || station.tags.length > 0) && (
          <p className="text-sm leading-snug text-fg-muted">
            {[station.country, station.tags.slice(0, 2).join(', ')].filter(Boolean).join(' — ')}
          </p>
        )}

        {(isPlayable || safeHomepageUrl) && (
          <div className="mt-auto flex items-center justify-between gap-2 pt-3">
            {isPlayable ? (
              <InlinePlayer src={station.streamUrl!} />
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
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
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
