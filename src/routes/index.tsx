import { useEffect, useRef, useState } from 'react'
import { createFileRoute, useRouter } from '@tanstack/react-router'
import { fetchCountries, fetchStationCount, fetchStations } from '@/server/functions/stations.fn'
import { usePlayer } from '@/features/player/context/PlayerContext'
import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { Station } from '@/domain/station'
import { CountryFilterBar } from '@/features/stations/components/CountryFilterBar'
import { StationGrid } from '@/features/stations/components/StationGrid'
import { parseStationsSearch, type StationsSearch } from '@/features/stations/search'

export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): StationsSearch =>
    parseStationsSearch(search),
  loaderDeps: ({ search }) => ({
    q: search.q,
    country: search.country,
  }),
  loader: async ({ deps }) => {
    const [countries, totalStations, stationsResult] = await Promise.all([
      fetchCountries().catch(() => [] as string[]),
      fetchStationCount().catch(() => null),
      fetchStations({
        data: {
          query: deps.q,
          country: deps.country,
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
  const { q = '', country = null } = Route.useSearch()
  const { countries, totalStations, stationsResult } = Route.useLoaderData()
  const navigate = Route.useNavigate()
  const router = useRouter()
  const { currentStation, setCurrentStation, setQueue } = usePlayer()

  const [extraItems, setExtraItems] = useState<Station[]>([])
  const [extraHasMore, setExtraHasMore] = useState<boolean | null>(null)
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)

  const requestIdRef = useRef(0)
  const preselectedRef = useRef(false)

  useEffect(() => {
    requestIdRef.current += 1
    preselectedRef.current = false
    setExtraItems([])
    setExtraHasMore(null)
    setLoadMoreError(null)
    setLoadingMore(false)
  }, [stationsResult])

  const initialItems = stationsResult.ok ? stationsResult.items : []
  const items = extraItems.length > 0 ? [...initialItems, ...extraItems] : initialItems
  const hasMore = extraHasMore ?? (stationsResult.ok ? stationsResult.hasMore : false)
  const error = loadMoreError ?? (stationsResult.ok ? null : stationsResult.error)
  const lastCursorId = items[items.length - 1]?.id

  useEffect(() => {
    setQueue(items, {
      query: q || undefined,
      country: country ?? undefined,
      hasMore,
      lastCursorId,
    })
  }, [items, q, country, hasMore, lastCursorId, setQueue])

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
    void navigate({
      search: (prev) => ({
        ...prev,
        country: nextCountry ?? undefined,
      }),
    })
  }

  const loadMore = async () => {
    if (loadingMore || !hasMore) return
    const last = items[items.length - 1]
    if (!last) return

    setLoadingMore(true)
    setLoadMoreError(null)
    const id = ++requestIdRef.current
    try {
      const res = await fetchStations({
        data: {
          query: q || undefined,
          country: country ?? undefined,
          cursorId: last.id,
          pageSize: UI_PAGE_SIZE,
        },
      })
      if (id !== requestIdRef.current) return

      if (!res.ok) {
        setLoadMoreError(res.error)
        return
      }

      setExtraItems((prev) => [...prev, ...res.items])
      setExtraHasMore(res.hasMore)
    } catch {
      if (id !== requestIdRef.current) return
      setLoadMoreError('Failed to load stations')
    } finally {
      if (id === requestIdRef.current) {
        setLoadingMore(false)
      }
    }
  }

  const handleRetry = () => {
    if (loadMoreError) {
      void loadMore()
      return
    }
    void router.invalidate()
  }

  return (
    <main>
      <header className="mb-6 flex flex-col gap-4 border-b border-border pb-4 sm:mb-10 sm:gap-6 sm:pb-6">
        <div>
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
        </div>

        <CountryFilterBar
          countries={countries}
          activeCountry={country}
          onSelectCountry={handleSelectCountry}
        />
      </header>

      <StationGrid
        items={items}
        currentStationId={currentStation?.id ?? null}
        activeCountry={country}
        submittedQuery={q}
        loading={false}
        loadingMore={loadingMore}
        hasMore={hasMore}
        error={error}
        onSelectStation={setCurrentStation}
        onRetry={handleRetry}
        onLoadMore={() => {
          void loadMore()
        }}
      />
    </main>
  )
}
