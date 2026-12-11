import { useEffect, useEffectEvent, useRef } from 'react'
import type { Station } from '@/domain/station'
import { StationCard } from '@/features/stations/components/StationCard'

// Start loading before the end of the list comes into view.
const INFINITE_SCROLL_ROOT_MARGIN = '600px 0px'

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
  /** Load more automatically near the end of the list instead of showing a button. */
  infiniteScroll?: boolean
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
  infiniteScroll = false,
}: StationGridProps) {
  const sentinelRef = useRef<HTMLDivElement>(null)
  const handleLoadMore = useEffectEvent(() => onLoadMore())
  // Pause on error so a failing request is only repeated when the user retries.
  const isObserving = infiniteScroll && hasMore && !loadingMore && !error

  useEffect(() => {
    // Re-observe whenever the list changes: a new observer reports the sentinel's current
    // visibility, so a batch too short to push it out of range triggers the next one.
    void items
    const sentinel = sentinelRef.current
    if (!isObserving || !sentinel) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        observer.disconnect()
        handleLoadMore()
      },
      { rootMargin: INFINITE_SCROLL_ROOT_MARGIN },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [isObserving, items])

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

  // After scrolling, the top of the list is off-screen, so surface errors where the user is.
  const isErrorBelowList = infiniteScroll && items.length > 0
  const errorPanel = error && !loading && (
    <div
      className={`${isErrorBelowList ? 'mt-4' : 'mb-4'} flex flex-col items-start gap-4 rounded-md border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between`}
    >
      <p className="font-mono text-xs text-fg-muted">{error}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-sm border border-border px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-fg"
      >
        Retry
      </button>
    </div>
  )

  return (
    <section>
      {!isErrorBelowList && errorPanel}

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

      {isErrorBelowList && errorPanel}

      {infiniteScroll && hasMore && items.length > 0 && (
        <div
          ref={sentinelRef}
          role="status"
          className="mt-4 flex h-11 items-center justify-center font-mono text-xs uppercase tracking-widest text-fg-muted"
        >
          {loadingMore && 'Loading...'}
        </div>
      )}

      {!infiniteScroll && hasMore && items.length > 0 && (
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
