import { createFileRoute, useRouter } from '@tanstack/react-router'
import { X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { Station } from '@/domain/station'
import { filterFavoriteStations } from '@/features/favorites/storage'
import { useFavorites } from '@/features/favorites/useFavorites'
import { usePlayer } from '@/features/player/context/PlayerContext'
import { CountryFilterBar } from '@/features/stations/components/CountryFilterBar'
import { StationGrid } from '@/features/stations/components/StationGrid'
import { parseStationsSearch, type StationsSearch } from '@/features/stations/search'
import { fetchCountries, fetchStationCount, fetchStations } from '@/server/functions/stations.fn'

const EMPTY_STATIONS: Station[] = []

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): StationsSearch => parseStationsSearch(search),
  // Favorites is client-only — omit it from loaderDeps so toggling the view
  // does not replace stationsResult with an empty stub (which flashed "No
  // stations available" on the way back to Recommendation).
  loaderDeps: ({ search }) => ({
    q: search.q,
    country: search.country,
    tag: search.tag,
  }),
  loader: async ({ deps }) => {
    const [countries, totalStations, stationsResult] = await Promise.all([
      fetchCountries().catch(() => [] as string[]),
      fetchStationCount().catch(() => null),
      fetchStations({
        data: {
          query: deps.q,
          country: deps.country,
          ...(deps.tag ? { tag: deps.tag } : {}),
          pageSize: UI_PAGE_SIZE,
        },
      }),
    ])

    return {
      countries,
      totalStations,
      stationsResult,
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
  } = Route.useSearch()
  const { countries, totalStations, stationsResult } = Route.useLoaderData()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const { currentStation, setCurrentStation, playStation, setQueue } = usePlayer()
  const { favorites } = useFavorites()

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

  const serverItems = useMemo(() => {
    const base = stationsResult.ok ? stationsResult.items : EMPTY_STATIONS
    const extra = isCurrentSource ? paginationState.extraItems : EMPTY_STATIONS
    return extra.length > 0 ? [...base, ...extra] : base
  }, [stationsResult, isCurrentSource, paginationState.extraItems])

  const items = useMemo(
    () => (isFavoritesActive ? filterFavoriteStations(favorites, q) : serverItems),
    [isFavoritesActive, favorites, q, serverItems],
  )
  const hasMore = isFavoritesActive
    ? false
    : ((isCurrentSource ? paginationState.extraHasMore : null) ??
      (stationsResult.ok ? stationsResult.hasMore : false))
  const error = isFavoritesActive
    ? null
    : ((isCurrentSource ? paginationState.loadMoreError : null) ??
      (stationsResult.ok ? null : stationsResult.error))
  const lastCursorId = isFavoritesActive ? undefined : items[items.length - 1]?.id

  useEffect(() => {
    setQueue(items, {
      query: isFavoritesActive ? undefined : q || undefined,
      country: isFavoritesActive ? undefined : (country ?? undefined),
      tag: isFavoritesActive ? undefined : (tag ?? undefined),
      hasMore,
      lastCursorId,
    })
  }, [items, isFavoritesActive, q, country, tag, hasMore, lastCursorId, setQueue])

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

  const handleSelectCountry = (nextCountry: string | null) => {
    requestIdRef.current += 1
    setLoadingMore(false)
    void navigate({
      search: (prev) => ({
        ...prev,
        // `q` is exclusive (see parseStationsSearch), so clear it or the filter is dropped.
        q: undefined,
        favorites: undefined,
        tag: undefined,
        country: nextCountry ?? undefined,
      }),
    })
  }

  const handleSelectFavorites = () => {
    requestIdRef.current += 1
    setLoadingMore(false)
    void navigate({
      search: (prev) => ({
        ...prev,
        q: undefined,
        country: undefined,
        tag: undefined,
        favorites: isFavoritesActive ? undefined : true,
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

  return (
    <main>
      <header className="mb-6 flex flex-col gap-4 border-b border-border pb-4 sm:mb-10 sm:gap-6 sm:pb-6">
        <CountryFilterBar
          countries={countries}
          activeCountry={country}
          isFavoritesActive={isFavoritesActive}
          onSelectCountry={handleSelectCountry}
          onSelectFavorites={handleSelectFavorites}
        />

        {tag && !isFavoritesActive && (
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
              Tag filter
            </span>
            <button
              type="button"
              onClick={handleClearTag}
              aria-label={`Clear tag filter ${tag}`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-fg bg-fg px-2.5 py-1 font-mono text-xs text-bg transition-opacity hover:opacity-85"
            >
              #{tag}
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        )}
      </header>

      <StationGrid
        items={items}
        activeCountry={country}
        activeTag={tag}
        isFavoritesView={isFavoritesActive}
        submittedQuery={q}
        loading={false}
        loadingMore={loadingMore}
        hasMore={hasMore}
        error={error}
        onSelectStation={playStation}
        onRetry={handleRetry}
        onLoadMore={() => {
          void loadMore()
        }}
      />

      <footer className="mt-6 border-t border-border pt-4 sm:mt-10 sm:pt-6">
        <p className="mb-2 text-[11px] uppercase tracking-[0.25em] text-fg-muted sm:text-xs">
          Live streams
        </p>
        <h1 className="font-mono text-2xl font-semibold tracking-tight text-fg sm:text-3xl lg:text-4xl">
          {q ? `Results for "${q}"` : 'Radio Stations'}
        </h1>
        {!q && totalStations !== null && (
          <p className="mt-2 font-mono text-sm text-fg-muted sm:text-base">
            Explore {totalStations.toLocaleString('en-US')} stations around the world
          </p>
        )}
      </footer>
    </main>
  )
}
