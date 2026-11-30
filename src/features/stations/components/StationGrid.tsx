import type { Station } from '@/domain/station'
import { StationCard } from '@/features/stations/components/StationCard'

type StationGridProps = {
  items: Station[]
  currentStationId: string | null
  activeCountry: string | null
  activeTag?: string | null
  isFavoritesView?: boolean
  submittedQuery: string
  loading: boolean
  loadingMore: boolean
  hasMore: boolean
  error: string | null
  onSelectStation: (station: Station) => void
  onRetry: () => void
  onLoadMore: () => void
}

export function StationGrid({
  items,
  currentStationId,
  activeCountry,
  activeTag = null,
  isFavoritesView = false,
  submittedQuery,
  loading,
  loadingMore,
  hasMore,
  error,
  onSelectStation,
  onRetry,
  onLoadMore,
}: StationGridProps) {
  const heading = isFavoritesView
    ? submittedQuery
      ? 'Matching Favorites'
      : 'Favorite Stations'
    : activeTag
      ? `Stations tagged #${activeTag}`
      : activeCountry
        ? `Stations in ${activeCountry}`
        : submittedQuery
          ? 'Matching Stations'
          : 'Recommended Stations'

  const emptyMessage = isFavoritesView
    ? submittedQuery
      ? `No favorite stations found for "${submittedQuery}"`
      : 'No favorite stations yet — tap the heart in the player to save one'
    : submittedQuery
      ? `No stations found for "${submittedQuery}"`
      : activeTag
        ? `No stations found with tag "${activeTag}"`
        : activeCountry
          ? `No stations found for ${activeCountry}`
          : 'No stations available'

  return (
    <section>
      <header className="mb-3 flex items-end justify-between gap-4 sm:mb-4">
        <h2 className="font-mono text-base font-semibold tracking-tight text-fg sm:text-lg">
          {heading}
        </h2>
        <span className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
          {items.length.toString().padStart(2, '0')} shown
        </span>
      </header>

      {error && !loading && (
        <div className="mb-4 flex items-center justify-between gap-4 rounded-md border border-border bg-surface p-4">
          <p className="font-mono text-xs text-fg-muted">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-sm border border-border px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-fg"
          >
            Retry
          </button>
        </div>
      )}

      {loading && items.length === 0 ? (
        <p className="py-12 text-center font-mono text-xs uppercase tracking-widest text-fg-muted">
          Loading stations...
        </p>
      ) : !loading && items.length === 0 && !error ? (
        <p className="py-12 text-center font-mono text-xs uppercase tracking-widest text-fg-muted">
          {emptyMessage}
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((station) => (
            <StationCard
              key={station.id}
              station={station}
              isActive={currentStationId === station.id}
              onSelect={onSelectStation}
            />
          ))}
        </ul>
      )}

      {hasMore && items.length > 0 && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="rounded-sm border border-border px-5 py-2 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loadingMore ? 'Loading...' : 'See more'}
          </button>
        </div>
      )}
    </section>
  )
}
