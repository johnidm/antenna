import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { CountryBadge } from '@/components/ui/CountryBadge'
import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { CountrySummary, Station } from '@/domain/station'
import { usePlayer } from '@/features/player/PlayerContext'
import { CountryLink } from '@/features/stations/components/CountryLink'
import { StationGrid } from '@/features/stations/components/StationGrid'
import {
  buildCountryIntro,
  type CountryPageData,
  getGenreLabel,
} from '@/features/stations/country-page'
import { fetchStations } from '@/functions/stations.functions'

type CountryStationsProps = CountryPageData & {
  hasMore: boolean
  nearbyCountries: CountrySummary[]
}

const SECTION_HEADING = 'mb-3 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted'
const CHIP =
  'flex items-center gap-2 rounded-md border border-border bg-surface px-3 py-2 text-sm text-fg transition-colors hover:border-fg'

export function CountryStations({
  country,
  stations,
  topGenres,
  nearbyCountries,
  hasMore: initialHasMore,
}: CountryStationsProps) {
  const { playOrPause, setQueue } = usePlayer()
  const [items, setItems] = useState<Station[]>(stations)
  const [hasMore, setHasMore] = useState(initialHasMore)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadMore = async () => {
    const last = items.at(-1)
    if (loadingMore || !hasMore || !last) return

    setLoadingMore(true)
    setError(null)
    try {
      const res = await fetchStations({
        data: { country: country.name, cursorId: last.id, pageSize: UI_PAGE_SIZE },
      })
      if (!res.ok) {
        setError(res.error)
        return
      }
      setItems((previous) => [...previous, ...res.items])
      setHasMore(res.hasMore)
    } catch {
      setError('Failed to load stations')
    } finally {
      setLoadingMore(false)
    }
  }

  const handleSelectStation = (station: Station) => {
    playOrPause(station, () => {
      setQueue(items, { country: country.name, hasMore, lastCursorId: items.at(-1)?.id })
    })
  }

  return (
    <main>
      <header className="mb-6 border-b border-border pb-5 sm:mb-8 sm:pb-6">
        <nav
          aria-label="Breadcrumb"
          className="flex gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted"
        >
          <Link to="/countries" className="transition-colors hover:text-fg">
            Countries
          </Link>
          <span aria-hidden="true">/</span>
          <span className="truncate">{country.name}</span>
        </nav>
        <h1 className="mt-2 flex items-center gap-3 font-mono text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
          <CountryBadge code={country.code} size="md" />
          {country.name} Radio Stations
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-fg-muted">
          {buildCountryIntro(country, topGenres)}
        </p>
      </header>

      {topGenres.length > 0 && (
        <section className="mb-6">
          <h2 className={SECTION_HEADING}>Popular genres in {country.name}</h2>
          <ul className="flex flex-wrap gap-2">
            {topGenres.map((genre) => (
              <li key={genre.tag}>
                <Link to="/" search={{ country: country.name, tag: genre.tag }} className={CHIP}>
                  {getGenreLabel(genre.tag)}
                  <span className="font-mono text-xs tabular-nums text-fg-muted">
                    {genre.stationCount.toLocaleString('en-US')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <StationGrid
        items={items}
        activeCountry={country.name}
        submittedQuery=""
        loading={false}
        loadingMore={loadingMore}
        hasMore={hasMore}
        error={error}
        onSelectStation={handleSelectStation}
        onRetry={() => {
          void loadMore()
        }}
        onLoadMore={() => {
          void loadMore()
        }}
      />

      {nearbyCountries.length > 0 && (
        <section className="mt-10 border-t border-border pt-6">
          <h2 className={SECTION_HEADING}>Nearby countries</h2>
          <ul className="flex flex-wrap gap-2">
            {nearbyCountries.map((nearby) => (
              <li key={nearby.name}>
                <CountryLink name={nearby.name} code={nearby.code} className={CHIP}>
                  {nearby.name}
                  <span className="font-mono text-xs tabular-nums text-fg-muted">
                    {nearby.stationCount.toLocaleString('en-US')}
                  </span>
                </CountryLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
