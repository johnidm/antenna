import { Globe, Search, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CountryBadge } from '@/components/ui/CountryBadge'
import type { CountrySummary } from '@/domain/station'
import { CountryLink } from '@/features/stations/components/CountryLink'

type SortMode = 'popular' | 'alpha'

type CountriesDirectoryProps = {
  countries: CountrySummary[]
}

export function CountriesDirectory({ countries }: CountriesDirectoryProps) {
  const [filterQuery, setFilterQuery] = useState('')
  const [sortMode, setSortMode] = useState<SortMode>('popular')

  const totalStations = useMemo(
    () => countries.reduce((sum, country) => sum + country.stationCount, 0),
    [countries],
  )

  const filteredCountries = useMemo(() => {
    const term = filterQuery.trim().toLowerCase()
    const matches = term
      ? countries.filter(
          (country) =>
            country.name.toLowerCase().includes(term) ||
            Boolean(country.code?.toLowerCase().includes(term)),
        )
      : countries

    if (sortMode === 'alpha') {
      return [...matches].sort((a, b) => a.name.localeCompare(b.name))
    }

    return matches
  }, [countries, filterQuery, sortMode])

  return (
    <main>
      <header className="mb-6 border-b border-border pb-5 sm:mb-8 sm:pb-6">
        <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-fg-muted">
          <Globe className="h-3.5 w-3.5" aria-hidden="true" />
          Directory
        </p>
        <h1 className="mt-1 font-mono text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
          Countries
        </h1>
        <p className="mt-1.5 font-mono text-xs text-fg-muted">
          {countries.length.toLocaleString('en-US')} countries ·{' '}
          {totalStations.toLocaleString('en-US')} stations worldwide
        </p>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex h-10 w-full items-center rounded-md border border-border bg-surface px-3 transition-colors focus-within:border-fg sm:max-w-sm">
            <Search className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
            <input
              id="countries-filter"
              name="countriesFilter"
              type="text"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filter countries by name or code..."
              aria-label="Filter countries"
              className="ml-2.5 min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-fg-muted focus:outline-none"
            />
            {filterQuery && (
              <button
                type="button"
                onClick={() => setFilterQuery('')}
                aria-label="Clear filter"
                className="ml-1 inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <fieldset
            className="inline-flex w-fit items-center rounded-md border border-border bg-surface p-0.5"
            aria-label="Sort countries"
          >
            <button
              type="button"
              onClick={() => setSortMode('popular')}
              aria-pressed={sortMode === 'popular'}
              className={`cursor-pointer rounded-sm px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors ${
                sortMode === 'popular'
                  ? 'bg-fg text-bg'
                  : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
              }`}
            >
              Popular
            </button>
            <button
              type="button"
              onClick={() => setSortMode('alpha')}
              aria-pressed={sortMode === 'alpha'}
              className={`cursor-pointer rounded-sm px-3 py-1.5 font-mono text-xs uppercase tracking-wider transition-colors ${
                sortMode === 'alpha'
                  ? 'bg-fg text-bg'
                  : 'text-fg-muted hover:bg-surface-2 hover:text-fg'
              }`}
            >
              A–Z
            </button>
          </fieldset>
        </div>
      </header>

      {filteredCountries.length === 0 ? (
        <div className="flex flex-col items-center gap-3 py-12 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-fg-muted">
            {filterQuery.trim()
              ? `No countries match "${filterQuery.trim()}"`
              : 'No countries available'}
          </p>
          {filterQuery.trim() && (
            <button
              type="button"
              onClick={() => setFilterQuery('')}
              className="cursor-pointer rounded-sm border border-border px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-fg"
            >
              Clear filter
            </button>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredCountries.map((country) => (
            <li key={country.name}>
              <CountryLink
                name={country.name}
                code={country.code}
                title={`${country.name} (${country.stationCount.toLocaleString('en-US')} stations)`}
                className="group flex items-center gap-3 rounded-lg border border-border bg-surface px-3.5 py-3 transition-all duration-150 hover:border-fg/40 hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg"
              >
                <CountryBadge code={country.code} size="md" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">
                  {country.name}
                </span>
                <span className="shrink-0 font-mono text-xs tabular-nums text-fg-muted">
                  {country.stationCount.toLocaleString('en-US')}
                </span>
              </CountryLink>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
