import { Link } from '@tanstack/react-router'
import { ArrowLeft, ArrowUpRight, Dices, Loader2, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CountryBadge } from '@/components/ui/CountryBadge'
import {
  formatCoordinates,
  type GlobeCountry,
  type GlobeRegionId,
  getGlobeRegion,
} from '@/domain/geo'
import type { Station } from '@/domain/station'
import { GlobeStationRow } from '@/features/globe/components/GlobeStationRow'

type GlobeInspectorProps = {
  activeRegion: GlobeRegionId
  regionCountries: readonly GlobeCountry[]
  selectedCountry: GlobeCountry | null
  stations: readonly Station[]
  stationQuery: string
  loadingStations: boolean
  loadingMore: boolean
  hasMore: boolean
  error: string | null
  randomLoading: boolean
  onStationQueryChange: (value: string) => void
  onSelectCountry: (country: GlobeCountry) => void
  onClearCountry: () => void
  onResetRegion: () => void
  onSelectStation: (station: Station) => void
  onTuneRandom: () => void
  onLoadMore: () => void
  onRetry: () => void
}

export function GlobeInspector({
  activeRegion,
  regionCountries,
  selectedCountry,
  stations,
  stationQuery,
  loadingStations,
  loadingMore,
  hasMore,
  error,
  randomLoading,
  onStationQueryChange,
  onSelectCountry,
  onClearCountry,
  onResetRegion,
  onSelectStation,
  onTuneRandom,
  onLoadMore,
  onRetry,
}: GlobeInspectorProps) {
  const [countrySearch, setCountrySearch] = useState('')

  const regionDef = getGlobeRegion(activeRegion)

  const regionTotalStations = useMemo(
    () => regionCountries.reduce((sum, item) => sum + item.stationCount, 0),
    [regionCountries],
  )

  const filteredCountries = useMemo(() => {
    const term = countrySearch.trim().toLowerCase()
    if (!term) return regionCountries
    return regionCountries.filter(
      (country) =>
        country.name.toLowerCase().includes(term) || country.code.toLowerCase().includes(term),
    )
  }, [regionCountries, countrySearch])

  const scrollBottomPadding = 'pb-6 lg:pb-[calc(var(--player-height)+1.5rem)]'

  if (!selectedCountry) {
    return (
      <aside
        aria-label="Globe country explorer"
        className="flex min-h-0 flex-col border-t border-border bg-bg lg:h-full lg:w-[clamp(300px,28vw,410px)] lg:shrink-0 lg:border-l lg:border-t-0"
      >
        <div className="shrink-0 border-b border-border px-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-mono text-lg font-semibold tracking-tight text-fg">
                {activeRegion === 'all' ? 'Radio Globe' : regionDef.label}
              </h1>
              <p className="mt-0.5 font-mono text-xs text-fg-muted">
                {regionCountries.length.toLocaleString('en-US')} countries ·{' '}
                {regionTotalStations.toLocaleString('en-US')} stations
              </p>
            </div>
            <button
              type="button"
              onClick={onTuneRandom}
              disabled={randomLoading || regionCountries.length === 0}
              aria-busy={randomLoading}
              className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md bg-fg px-3 font-mono text-xs font-medium text-bg transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-50"
            >
              {randomLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Dices className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Tune random
            </button>
          </div>

          <p className="mt-2.5 text-xs text-fg-muted">
            Click any country or signal dot on the globe to inspect its stations.
          </p>

          <div className="relative mt-3 flex h-10 items-center rounded-md border border-border bg-surface px-2.5 transition-colors focus-within:border-fg sm:h-9">
            <Search className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
            <input
              id="globe-country-search"
              name="globeCountrySearch"
              type="text"
              value={countrySearch}
              onChange={(e) => setCountrySearch(e.target.value)}
              placeholder={
                activeRegion === 'all'
                  ? 'Jump to a country or ISO code...'
                  : `Filter countries in ${regionDef.label}...`
              }
              aria-label="Filter countries on globe"
              className="ml-2 min-w-0 flex-1 bg-transparent text-base text-fg placeholder:text-fg-muted focus:outline-none sm:text-xs"
            />
            {countrySearch && (
              <button
                type="button"
                onClick={() => setCountrySearch('')}
                aria-label="Clear country search"
                className="ml-1 inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        <div className={`sidebar-scroll min-h-0 flex-1 overflow-y-auto ${scrollBottomPadding}`}>
          {filteredCountries.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <p className="font-mono text-xs text-fg-muted">
                No countries {activeRegion === 'all' ? '' : `in ${regionDef.label} `}match &ldquo;
                {countrySearch.trim()}&rdquo;
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {activeRegion !== 'all' && (
                  <button
                    type="button"
                    onClick={onResetRegion}
                    className="cursor-pointer rounded-sm bg-fg px-2.5 py-1 font-mono text-[11px] text-bg transition-opacity hover:opacity-90"
                  >
                    Search worldwide
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setCountrySearch('')}
                  className="cursor-pointer rounded-sm border border-border px-2.5 py-1 font-mono text-[11px] text-fg transition-colors hover:border-fg"
                >
                  Clear filter
                </button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {filteredCountries.map((country) => (
                <li key={country.code}>
                  <button
                    type="button"
                    onClick={() => {
                      setCountrySearch('')
                      onSelectCountry(country)
                    }}
                    className="group flex w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
                  >
                    <CountryBadge code={country.code} />
                    <span className="min-w-0 flex-1 truncate text-sm text-fg">{country.name}</span>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-fg-muted">
                      {country.stationCount.toLocaleString('en-US')}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    )
  }

  return (
    <aside
      aria-label={`Stations in ${selectedCountry.name}`}
      className="flex min-h-0 flex-col border-t border-border bg-bg lg:h-full lg:w-[clamp(300px,28vw,410px)] lg:shrink-0 lg:border-l lg:border-t-0"
    >
      <div className="shrink-0 border-b border-border px-4 py-4">
        <button
          type="button"
          onClick={onClearCountry}
          className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-xs text-fg-muted transition-colors hover:text-fg focus-visible:outline-none focus-visible:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          {activeRegion === 'all' ? 'All countries' : regionDef.label}
        </button>

        <div className="mt-3 flex items-center gap-3">
          <CountryBadge code={selectedCountry.code} active size="md" />
          <div className="min-w-0 flex-1">
            <h1
              className="truncate font-mono text-base font-semibold tracking-tight text-fg sm:text-lg"
              title={selectedCountry.name}
            >
              {selectedCountry.name}
            </h1>
            <p className="mt-0.5 font-mono text-xs text-fg-muted">
              {selectedCountry.stationCount.toLocaleString('en-US')}{' '}
              {selectedCountry.stationCount === 1 ? 'station' : 'stations'} ·{' '}
              {formatCoordinates(selectedCountry.lon, selectedCountry.lat)}
            </p>
          </div>
        </div>

        <div className="mt-3.5 flex items-center gap-2">
          <button
            type="button"
            onClick={onTuneRandom}
            disabled={randomLoading}
            aria-busy={randomLoading}
            className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md bg-fg px-3 font-mono text-xs font-medium text-bg transition-opacity hover:opacity-90 disabled:cursor-wait disabled:opacity-50"
          >
            {randomLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Dices className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Tune random
          </button>

          <Link
            to="/"
            search={{ country: selectedCountry.primaryDbCountry }}
            title={`Open ${selectedCountry.name} in full station explorer`}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-border bg-surface px-3 font-mono text-xs text-fg-muted transition-colors hover:border-fg hover:text-fg"
          >
            Explorer
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="relative mt-3 flex h-10 items-center rounded-md border border-border bg-surface px-2.5 transition-colors focus-within:border-fg sm:h-9">
          <Search className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
          <input
            id="globe-station-search"
            name="globeStationSearch"
            type="text"
            value={stationQuery}
            onChange={(e) => onStationQueryChange(e.target.value)}
            placeholder={`Search in ${selectedCountry.name}...`}
            aria-label={`Search stations in ${selectedCountry.name}`}
            className="ml-2 min-w-0 flex-1 bg-transparent text-base text-fg placeholder:text-fg-muted focus:outline-none sm:text-xs"
          />
          {stationQuery && (
            <button
              type="button"
              onClick={() => onStationQueryChange('')}
              aria-label="Clear station search"
              className="ml-1 inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
            >
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div className={`sidebar-scroll min-h-0 flex-1 overflow-y-auto ${scrollBottomPadding}`}>
        {error && !loadingStations && (
          <div className="m-4 flex items-center justify-between gap-3 rounded-md border border-border bg-surface p-3">
            <p className="font-mono text-xs text-fg-muted">{error}</p>
            <button
              type="button"
              onClick={onRetry}
              className="shrink-0 cursor-pointer rounded-sm border border-border px-2.5 py-1 font-mono text-xs text-fg transition-colors hover:border-fg"
            >
              Retry
            </button>
          </div>
        )}

        {loadingStations && stations.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 py-12 text-center">
            <Loader2 className="h-4 w-4 animate-spin text-fg-muted" aria-hidden="true" />
            <p className="font-mono text-xs text-fg-muted">
              Loading stations from {selectedCountry.name}...
            </p>
          </div>
        ) : !loadingStations && stations.length === 0 && !error ? (
          <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
            <p className="font-mono text-xs text-fg-muted">
              {stationQuery.trim()
                ? `No stations in ${selectedCountry.name} match "${stationQuery.trim()}"`
                : `No playable stations available for ${selectedCountry.name}`}
            </p>
            {stationQuery.trim() && (
              <button
                type="button"
                onClick={() => onStationQueryChange('')}
                className="cursor-pointer rounded-sm border border-border px-2.5 py-1 font-mono text-[11px] text-fg transition-colors hover:border-fg"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          <>
            <ul className="divide-y divide-border">
              {stations.map((station) => (
                <GlobeStationRow key={station.id} station={station} onSelect={onSelectStation} />
              ))}
            </ul>

            {hasMore && (
              <div className="flex justify-center px-4 py-4">
                <button
                  type="button"
                  onClick={onLoadMore}
                  disabled={loadingMore}
                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border px-4 font-mono text-xs text-fg-muted transition-colors hover:border-fg hover:text-fg disabled:cursor-wait disabled:opacity-50"
                >
                  {loadingMore && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  {loadingMore ? 'Loading...' : 'See more'}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  )
}
