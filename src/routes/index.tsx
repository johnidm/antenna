import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { Heart, History, MapPin, Radio, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LINKS } from '@/config/links'
import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { Station } from '@/domain/station'
import { filterFavoriteStations } from '@/features/favorites/storage'
import { useFavorites } from '@/features/favorites/useFavorites'
import { filterHistoryStations } from '@/features/history/storage'
import { useHistory } from '@/features/history/useHistory'
import { usePlayer } from '@/features/player/context/PlayerContext'
import { StationGrid } from '@/features/stations/components/StationGrid'
import { parseStationsSearch, type StationsSearch } from '@/features/stations/search'
import { useCountries } from '@/features/stations/useCountries'
import { fetchStationCount, fetchStations, fetchUserCountry } from '@/server/functions/stations.fn'

const EMPTY_STATIONS: Station[] = []

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): StationsSearch => parseStationsSearch(search),
  // Favorites and recent history are client-only — omit them from loaderDeps so toggling
  // views does not replace stationsResult with an empty stub.
  loaderDeps: ({ search }) => ({
    q: search.q,
    country: search.country,
    tag: search.tag,
  }),
  loader: async ({ deps }) => {
    const [totalStations, stationsResult, yourCountry] = await Promise.all([
      fetchStationCount().catch(() => null),
      fetchStations({
        data: {
          query: deps.q,
          country: deps.country,
          ...(deps.tag ? { tag: deps.tag } : {}),
          pageSize: UI_PAGE_SIZE,
        },
      }),
      fetchUserCountry().catch(() => null),
    ])

    return {
      totalStations,
      stationsResult,
      yourCountry,
    }
  },
  component: StationsPage,
})

function StationsPage() {
  const {
    q = '',
    country = null,
    tag = null,
    favorites: isFavoritesActive = false,
    recent: isRecentActive = false,
  } = Route.useSearch()
  const { totalStations, stationsResult } = Route.useLoaderData()
  const countries = useCountries()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const { currentStation, setCurrentStation, playOrPause, setQueue } = usePlayer()
  const { favorites } = useFavorites()
  const { history } = useHistory()

  const [paginationState, setPaginationState] = useState<{
    source: typeof stationsResult
    extraItems: Station[]
    extraHasMore: boolean | null
    loadMoreError: string | null
  }>({
    source: stationsResult,
    extraItems: [],
    extraHasMore: null,
    loadMoreError: null,
  })
  const [loadingMore, setLoadingMore] = useState(false)

  const requestIdRef = useRef(0)
  const preselectedRef = useRef(false)
  const isCurrentSource = paginationState.source === stationsResult

  // Freeze the Recently Played order for as long as the view stays open, so playing a
  // station that's already in the list doesn't bump it to the top mid-browse. The order
  // is re-captured only when the view is (re-)entered.
  const historyRef = useRef(history)
  historyRef.current = history
  const recentOrderRef = useRef<string[] | null>(null)
  useEffect(() => {
    recentOrderRef.current = isRecentActive
      ? historyRef.current.map((entry) => entry.station.id)
      : null
  }, [isRecentActive])

  // Cancel any in-flight loadMore pagination whenever the route loader delivers a new source
  useEffect(() => {
    void stationsResult
    requestIdRef.current += 1
    setLoadingMore(false)
  }, [stationsResult])

  const serverItems = useMemo(() => {
    const base = stationsResult.ok ? stationsResult.items : EMPTY_STATIONS
    const extra = isCurrentSource ? paginationState.extraItems : EMPTY_STATIONS
    return extra.length > 0 ? [...base, ...extra] : base
  }, [stationsResult, isCurrentSource, paginationState.extraItems])

  const isFilteredView = isFavoritesActive || isRecentActive

  const items = useMemo(() => {
    if (isFavoritesActive) return filterFavoriteStations(favorites, q)
    if (isRecentActive) {
      const filtered = filterHistoryStations(history, q)
      const order = recentOrderRef.current
      if (!order) return filtered

      const orderIndex = new Map(order.map((id, index) => [id, index]))
      return [...filtered].sort((a, b) => {
        const indexA = orderIndex.get(a.id)
        const indexB = orderIndex.get(b.id)
        if (indexA === undefined && indexB === undefined) return 0
        if (indexA === undefined) return -1
        if (indexB === undefined) return 1
        return indexA - indexB
      })
    }
    return serverItems
  }, [isFavoritesActive, isRecentActive, favorites, history, q, serverItems])
  const hasMore = isFilteredView
    ? false
    : ((isCurrentSource ? paginationState.extraHasMore : null) ??
      (stationsResult.ok ? stationsResult.hasMore : false))
  const error = isFilteredView
    ? null
    : ((isCurrentSource ? paginationState.loadMoreError : null) ??
      (stationsResult.ok ? null : stationsResult.error))
  const lastCursorId = isFilteredView ? undefined : items[items.length - 1]?.id

  useEffect(() => {
    setQueue(items, {
      query: isFilteredView ? undefined : q || undefined,
      country: isFilteredView ? undefined : (country ?? undefined),
      tag: isFilteredView ? undefined : (tag ?? undefined),
      hasMore,
      lastCursorId,
    })
  }, [items, isFilteredView, q, country, tag, hasMore, lastCursorId, setQueue])

  useEffect(() => {
    if (preselectedRef.current) return
    if (currentStation) {
      preselectedRef.current = true
      return
    }
    const pick = items.find((s) => Boolean(s.streamUrl))
    if (pick) {
      setCurrentStation(pick)
      preselectedRef.current = true
    }
  }, [items, currentStation, setCurrentStation])

  const handleSelectStation = (station: Station) => {
    playOrPause(station)
  }

  const handleClearCountry = () => {
    requestIdRef.current += 1
    setLoadingMore(false)
    void navigate({
      search: (prev) => ({
        ...prev,
        country: undefined,
      }),
    })
  }

  const handleClearTag = () => {
    requestIdRef.current += 1
    setLoadingMore(false)
    void navigate({
      search: (prev) => ({
        ...prev,
        tag: undefined,
      }),
    })
  }

  const handleClearView = () => {
    requestIdRef.current += 1
    setLoadingMore(false)
    void navigate({
      search: {},
    })
  }

  const loadMore = async () => {
    if (loadingMore || !hasMore) return
    const last = items[items.length - 1]
    if (!last) return

    setLoadingMore(true)
    setPaginationState((prev) => ({
      source: stationsResult,
      extraItems: prev.source === stationsResult ? prev.extraItems : [],
      extraHasMore: prev.source === stationsResult ? prev.extraHasMore : null,
      loadMoreError: null,
    }))
    const id = ++requestIdRef.current
    try {
      const res = await fetchStations({
        data: {
          query: q || undefined,
          country: country ?? undefined,
          ...(tag ? { tag } : {}),
          cursorId: last.id,
          pageSize: UI_PAGE_SIZE,
        },
      })
      if (id !== requestIdRef.current) return

      if (!res.ok) {
        setPaginationState((prev) => ({
          source: stationsResult,
          extraItems: prev.source === stationsResult ? prev.extraItems : [],
          extraHasMore: prev.source === stationsResult ? prev.extraHasMore : null,
          loadMoreError: res.error,
        }))
        return
      }

      setPaginationState((prev) => ({
        source: stationsResult,
        extraItems: [...(prev.source === stationsResult ? prev.extraItems : []), ...res.items],
        extraHasMore: res.hasMore,
        loadMoreError: null,
      }))
    } catch {
      if (id !== requestIdRef.current) return
      setPaginationState((prev) => ({
        source: stationsResult,
        extraItems: prev.source === stationsResult ? prev.extraItems : [],
        extraHasMore: prev.source === stationsResult ? prev.extraHasMore : null,
        loadMoreError: 'Failed to load stations',
      }))
    } finally {
      if (id === requestIdRef.current) {
        setLoadingMore(false)
      }
    }
  }

  const handleRetry = () => {
    if (isCurrentSource && paginationState.loadMoreError) {
      void loadMore()
      return
    }
    void router.invalidate()
  }

  const hasActiveFilterHeader =
    isFavoritesActive || isRecentActive || Boolean(country) || Boolean(tag) || Boolean(q)

  return (
    <main>
      {hasActiveFilterHeader && (
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4 sm:mb-6">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            {isFavoritesActive && (
              <span className="inline-flex items-center gap-2 font-mono text-sm font-semibold tracking-tight text-fg">
                <Heart className="h-4 w-4 shrink-0" fill="currentColor" aria-hidden="true" />
                Favorites
              </span>
            )}

            {isRecentActive && (
              <span className="inline-flex items-center gap-2 font-mono text-sm font-semibold tracking-tight text-fg">
                <History className="h-4 w-4 shrink-0" aria-hidden="true" />
                Recently Played
              </span>
            )}

            {q && !isFilteredView && (
              <span className="inline-flex min-w-0 items-center gap-2 font-mono text-sm font-semibold tracking-tight text-fg">
                <Search className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
                <span className="truncate">Results for &ldquo;{q}&rdquo;</span>
              </span>
            )}

            {country && !isFilteredView && (
              <button
                type="button"
                onClick={handleClearCountry}
                aria-label={`Clear country filter ${country}`}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-fg bg-fg px-3 py-1.5 font-mono text-xs text-bg transition-opacity hover:opacity-85"
              >
                <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="max-w-[16rem] truncate">{country}</span>
                <X className="h-3 w-3 shrink-0" aria-hidden="true" />
              </button>
            )}

            {tag && !isFilteredView && (
              <button
                type="button"
                onClick={handleClearTag}
                aria-label={`Clear tag filter ${tag}`}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-fg bg-fg px-3 py-1.5 font-mono text-xs text-bg transition-opacity hover:opacity-85"
              >
                #{tag}
                <X className="h-3 w-3 shrink-0" aria-hidden="true" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleClearView}
            className="inline-flex cursor-pointer items-center gap-1 rounded-sm border border-border px-2.5 py-1 font-mono text-[11px] uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg"
          >
            Clear
          </button>
        </header>
      )}

      <StationGrid
        items={items}
        activeCountry={country}
        activeTag={tag}
        isFavoritesView={isFavoritesActive}
        isRecentView={isRecentActive}
        submittedQuery={q}
        loading={false}
        loadingMore={loadingMore}
        hasMore={hasMore}
        error={error}
        onSelectStation={handleSelectStation}
        onRetry={handleRetry}
        onLoadMore={() => {
          void loadMore()
        }}
      />

      <footer className="mt-10 flex flex-col gap-4 border-t border-border pt-6 sm:mt-14 sm:flex-row sm:items-end sm:justify-between sm:pt-8">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            Live streams
          </p>
          <h1 className="mt-1 break-words font-mono text-base font-semibold tracking-tight text-fg sm:text-lg">
            {q ? `Results for "${q}"` : 'Radio Stations'}
          </h1>
          {!q && totalStations !== null && (
            <p className="mt-1 font-mono text-xs text-fg-muted">
              Explore {totalStations.toLocaleString('en-US')} stations around the world
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] uppercase tracking-widest text-fg-muted">
          {!q && countries.length > 0 && (
            <>
              <Link to="/countries" className="transition-colors hover:text-fg">
                {countries.length} countries
              </Link>
              <span aria-hidden="true" className="text-border">
                ·
              </span>
            </>
          )}
          <Link to="/about" className="transition-colors hover:text-fg">
            About
          </Link>
          <span aria-hidden="true" className="text-border">
            ·
          </span>
          <a
            href={LINKS.github}
            target="_blank"
            rel="noopener noreferrer"
            className="transition-colors hover:text-fg"
          >
            GitHub
          </a>
        </div>
      </footer>
    </main>
  )
}
