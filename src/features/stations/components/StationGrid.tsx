import type { Station } from '@/domain/station'
import { StationCard } from '@/features/stations/components/StationCard'

type StationGridProps = {
  items: Station[]
  activeCountry: string | null
  activeTag?: string | null
  isFavoritesView?: boolean
  isRecentView?: boolean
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
  activeCountry,
  activeTag = null,
  isFavoritesView = false,
  isRecentView = false,
  submittedQuery,
  loading,
  loadingMore,
  hasMore,
  error,
  onSelectStation,
  onRetry,
  onLoadMore,
}: StationGridProps) {
  const emptyMessage = isFavoritesView
    ? submittedQuery
      ? `No favorite stations found for "${submittedQuery}"`
      : 'No favorite stations yet — tap the heart in the player to save one'
    : isRecentView
      ? submittedQuery
        ? `No recently played stations found for "${submittedQuery}"`
        : 'No recently played stations yet — play a station to see it here'
      : submittedQuery
        ? `No stations found for "${submittedQuery}"`
        : activeTag && activeCountry
          ? `No stations found with tag "${activeTag}" in ${activeCountry}`
          : activeTag
            ? `No stations found with tag "${activeTag}"`
            : activeCountry
              ? `No stations found for ${activeCountry}`
              : 'No stations available'

  return (
    <section>
      {error && !loading && (
        <div className="mb-4 flex flex-col items-start gap-4 rounded-md border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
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
            <StationCard key={station.id} station={station} onSelect={onSelectStation} />
          ))}
        </ul>
      )}

      {hasMore && items.length > 0 && (
        <div className="mt-4 flex justify-center">
          <button
            type="button"
            onClick={onLoadMore}
            disabled={loadingMore}
            className="flex h-11 items-center rounded-sm border border-border px-5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg disabled:cursor-not-allowed disabled:opacity-50 sm:h-auto sm:py-2"
          >
            {loadingMore ? 'Loading...' : 'See more'}
          </button>
        </div>
      )}
    </section>
  )
}
