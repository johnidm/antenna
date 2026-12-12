import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { Radio } from 'lucide-react'
import { useEffect, useMemo, useRef } from 'react'
import { LINKS } from '@/config/links'
import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { CountrySummary, Station } from '@/domain/station'
import { useFavorites } from '@/features/favorites/useFavorites'
import { useHistory } from '@/features/history/useHistory'
import { usePlayer } from '@/features/player/PlayerContext'
import {
  parseStationsSearch,
  type StationsSearch,
  toBrowseView,
} from '@/features/stations/browse-view'
import { DailyDiscoveryBanner } from '@/features/stations/components/DailyDiscoveryBanner'
import { PopularGenres } from '@/features/stations/components/PopularGenres'
import { StationGrid } from '@/features/stations/components/StationGrid'
import { resolveHomeCanonical } from '@/features/stations/country-page'
import { createStationList } from '@/features/stations/station-list'
import { useDailyDiscovery } from '@/features/stations/useDailyDiscovery'
import { fetchStationPage, useStationList } from '@/features/stations/useStationList'
import {
  fetchDailyDiscovery,
  fetchStationCount,
  fetchStations,
  fetchUserCountry,
} from '@/functions/stations.functions'
import { useCountries } from '@/hooks/useCountries'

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
    const [totalStations, stationsResult, yourCountry, dailyDiscovery] = await Promise.all([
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
      fetchDailyDiscovery().catch(() => null),
    ])

    return {
      totalStations,
      stationsResult,
      yourCountry,
      dailyDiscovery,
    }
  },
  // A country-only filter duplicates that country's page, so its canonical points there.
  // Every other search/view variant consolidates onto the home URL.
  head: ({ match, matches }) => {
    const rootData = matches[0]?.loaderData as { countries?: CountrySummary[] } | undefined
    const href = resolveHomeCanonical(match.search, rootData?.countries ?? [])
    return { links: [{ rel: 'canonical', href }] }
  },
  component: StationsPage,
})

function StationsPage() {
  const view = toBrowseView(Route.useSearch())
  const q = view.kind === 'search' ? view.query : ''
  const country = view.kind === 'filtered' ? (view.country ?? null) : null
  const tag = view.kind === 'filtered' ? (view.tag ?? null) : null
  const isFavoritesActive = view.kind === 'favorites'
  const isRecentActive = view.kind === 'recent'
  const { totalStations, stationsResult, dailyDiscovery } = Route.useLoaderData()
  const daily = useDailyDiscovery(dailyDiscovery)
  const countries = useCountries()
  const router = useRouter()
  const { currentStation, setCurrentStation, hasClosedPlayer, playOrPause, setQueue } = usePlayer()
  const { favorites } = useFavorites()
  const { history } = useHistory()

  const preselectedRef = useRef(false)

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

  // The loader's page seeds the list; a new loader result starts a new one.
  const list = useMemo(
    () =>
      createStationList({
        filters: { query: q || undefined, country: country ?? undefined, tag: tag ?? undefined },
        seed: stationsResult,
        fetchPage: fetchStationPage,
      }),
    [stationsResult, q, country, tag],
  )
  const listed = useStationList(list)

  const isFilteredView = isFavoritesActive || isRecentActive
  const isDiscoveryView = view.kind === 'recommendations'

  const items = useMemo(() => {
    if (isFavoritesActive) return favorites
    if (isRecentActive) {
      const played = history.map((entry) => entry.station)
      const order = recentOrderRef.current
      if (!order) return played

      const orderIndex = new Map(order.map((id, index) => [id, index]))
      return played.sort((a, b) => {
        const indexA = orderIndex.get(a.id)
        const indexB = orderIndex.get(b.id)
        if (indexA === undefined && indexB === undefined) return 0
        if (indexA === undefined) return -1
        if (indexB === undefined) return 1
        return indexA - indexB
      })
    }
    return listed.items
  }, [isFavoritesActive, isRecentActive, favorites, history, listed.items])
  const hasMore = !isFilteredView && listed.hasMore
  const error = isFilteredView ? null : listed.error
  const lastCursorId = isFilteredView ? undefined : items[items.length - 1]?.id

  useEffect(() => {
    setQueue(items, {
      query: isFilteredView ? undefined : q || undefined,
      country: isFilteredView ? undefined : (country ?? undefined),
      tag: isFilteredView ? undefined : (tag ?? undefined),
      // Random samples have no cursor; continuing from one would play the alphabetical catalog.
      hasMore: isDiscoveryView ? false : hasMore,
      lastCursorId,
    })
  }, [items, isFilteredView, isDiscoveryView, q, country, tag, hasMore, lastCursorId, setQueue])

  useEffect(() => {
    if (preselectedRef.current || hasClosedPlayer) return
    if (currentStation) {
      preselectedRef.current = true
      return
    }
    const pick = items.find((s) => Boolean(s.streamUrl))
    if (pick) {
      setCurrentStation(pick)
      preselectedRef.current = true
    }
  }, [items, currentStation, hasClosedPlayer, setCurrentStation])

  const handleSelectStation = (station: Station) => {
    playOrPause(station)
  }

  const loadMore = () => {
    void list.loadMore()
  }

  const handleRetry = () => {
    // A failed first page can only be fetched again by the loader.
    if (stationsResult.ok) {
      loadMore()
      return
    }
    void router.invalidate()
  }

  // Favorites and Recently Played carry no tag, so the chips there jump into the catalog genre.
  const showPopularGenres = !q

  const pageTitle = isFavoritesActive
    ? 'Favorites'
    : isRecentActive
      ? 'Recently Played'
      : q
        ? `Results for "${q}"`
        : 'Radio Stations'

  return (
    <main>
      {showPopularGenres && <PopularGenres activeTag={tag} activeCountry={country} />}

      {isDiscoveryView && daily && (
        <DailyDiscoveryBanner station={daily.station} onSelect={handleSelectStation} />
      )}

      <StationGrid
        items={items}
        activeCountry={country}
        activeTag={tag}
        isFavoritesView={isFavoritesActive}
        isRecentView={isRecentActive}
        submittedQuery={q}
        loading={false}
        loadingMore={listed.loadingMore}
        hasMore={hasMore}
        infiniteScroll={isDiscoveryView}
        error={error}
        onSelectStation={handleSelectStation}
        onRetry={handleRetry}
        onLoadMore={loadMore}
      />

      <footer className="mt-10 flex flex-col gap-4 border-t border-border pt-6 sm:mt-14 sm:flex-row sm:items-end sm:justify-between sm:pt-8">
        <div>
          <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            Live streams
          </p>
          <h1 className="mt-1 break-words font-mono text-base font-semibold tracking-tight text-fg sm:text-lg">
            {pageTitle}
          </h1>
          {!q && !isFilteredView && totalStations !== null && (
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
