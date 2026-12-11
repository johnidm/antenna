import { Link, useRouter, useRouterState } from '@tanstack/react-router'
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Dices,
  Download,
  Flag,
  Globe,
  Heart,
  History,
  Home,
  Info,
  Loader2,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { useSidebar } from '@/components/layout/SidebarContext'
import { CountryBadge } from '@/components/ui/CountryBadge'
import { SITE_TAGLINE } from '@/config/meta'
import type { CountrySummary } from '@/domain/station'
import { useFavorites } from '@/features/favorites/useFavorites'
import { useHistory } from '@/features/history/useHistory'
import { usePlayer } from '@/features/player/PlayerContext'
import { useInstallPrompt } from '@/features/pwa/useInstallPrompt'
import { parseStationsSearch } from '@/features/stations/search'
import { useUserCountry } from '@/hooks/useUserCountry'

const INITIAL_COUNTRIES_COUNT = 7

type SidebarProps = {
  countries: CountrySummary[]
}

export function Sidebar({ countries }: SidebarProps) {
  const router = useRouter()
  const { isDesktopCollapsed, isMobileOpen, closeMobile } = useSidebar()
  const { playRandom, randomLoading } = usePlayer()
  const { canInstall, promptInstall } = useInstallPrompt()
  const { favorites } = useFavorites()
  const { history } = useHistory()
  const yourCountry = useUserCountry()

  const [isCountriesExpanded, setIsCountriesExpanded] = useState(false)
  const [countryFilter, setCountryFilter] = useState('')

  const { pathname, activeCountry, activeTag, activeQuery, isFavoritesActive, isRecentActive } =
    useRouterState({
      select: (state) => {
        const currentPathname = state.location.pathname
        const parsed =
          currentPathname === '/'
            ? parseStationsSearch(state.location.search as Record<string, unknown>)
            : {}
        return {
          pathname: currentPathname,
          activeCountry: parsed.country ?? null,
          activeTag: parsed.tag ?? null,
          activeQuery: parsed.q ?? null,
          isFavoritesActive: parsed.favorites === true,
          isRecentActive: parsed.recent === true,
        }
      },
    })

  const isHomeExact =
    pathname === '/' &&
    !isFavoritesActive &&
    !isRecentActive &&
    activeCountry === null &&
    activeTag === null &&
    activeQuery === null
  const isAboutActive = pathname === '/about'
  const isGlobeActive = pathname === '/globe'
  const isCountriesActive = pathname === '/countries' || pathname.startsWith('/countries/')
  const isFavoritesSelected = pathname === '/' && isFavoritesActive
  const isRecentSelected = pathname === '/' && isRecentActive
  const isYourCountrySelected =
    pathname === '/' &&
    !isFavoritesActive &&
    !isRecentActive &&
    yourCountry !== null &&
    activeCountry === yourCountry

  const yourCountryCode = useMemo(() => {
    if (!yourCountry) return null
    return countries.find((c) => c.name === yourCountry)?.code ?? null
  }, [countries, yourCountry])

  const surpriseScope =
    pathname === '/' && !isFavoritesActive && !isRecentActive
      ? [activeCountry, activeTag ? `#${activeTag}` : null].filter(Boolean).join(' · ')
      : ''
  const surpriseTitle = surpriseScope ? `Surprise me (${surpriseScope})` : 'Surprise me'

  const visibleCountries = useMemo(() => {
    if (isCountriesExpanded) {
      const term = countryFilter.trim().toLowerCase()
      if (!term) return countries
      return countries.filter(
        (c) => c.name.toLowerCase().includes(term) || Boolean(c.code?.toLowerCase().includes(term)),
      )
    }

    const topSlice = countries.slice(0, INITIAL_COUNTRIES_COUNT)
    if (!activeCountry || topSlice.some((c) => c.name === activeCountry)) {
      return topSlice
    }

    const activeSummary = countries.find((c) => c.name === activeCountry)
    if (!activeSummary) return topSlice

    return [activeSummary, ...topSlice.slice(0, Math.max(0, INITIAL_COUNTRIES_COUNT - 1))]
  }, [countries, isCountriesExpanded, countryFilter, activeCountry])

  const hasMoreCountries = countries.length > INITIAL_COUNTRIES_COUNT
  const remainingCountriesCount = Math.max(0, countries.length - INITIAL_COUNTRIES_COUNT)

  const handleSurpriseMe = () => {
    closeMobile()
    if (pathname === '/') {
      const isFilteredView = isFavoritesActive || isRecentActive
      void playRandom({
        country: isFilteredView ? undefined : (activeCountry ?? undefined),
        tag: isFilteredView ? undefined : (activeTag ?? undefined),
      })
      return
    }
    void playRandom()
  }

  const handleRecommendationsClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    closeMobile()
    if (isHomeExact) {
      event.preventDefault()
      // Otherwise the shorter refreshed list leaves the user at its end, triggering infinite scroll.
      window.scrollTo({ top: 0, behavior: 'instant' })
      void router.invalidate()
    }
  }

  const handleInstallClick = () => {
    closeMobile()
    void promptInstall()
  }

  const handleToggleExpandCountries = () => {
    setIsCountriesExpanded((prev) => {
      if (prev) {
        setCountryFilter('')
      }
      return !prev
    })
  }

  const renderFullNav = (variant: 'desktop' | 'mobile') => (
    <nav aria-label="Main navigation" className="flex flex-col">
      {/* Group 1: Primary Navigation */}
      <div className="flex flex-col gap-0.5" data-sidebar-group="primary">
        <Link
          to="/"
          search={{}}
          onClick={closeMobile}
          aria-current={isHomeExact ? 'page' : undefined}
          className={`sidebar-item ${isHomeExact ? 'sidebar-item--active' : ''}`}
        >
          <Home
            className="h-[18px] w-[18px] shrink-0"
            strokeWidth={isHomeExact ? 2.25 : 1.75}
            aria-hidden="true"
          />
          <span className="truncate">Home</span>
        </Link>

        <Link
          to="/about"
          onClick={closeMobile}
          aria-current={isAboutActive ? 'page' : undefined}
          className={`sidebar-item ${isAboutActive ? 'sidebar-item--active' : ''}`}
        >
          <Info
            className="h-[18px] w-[18px] shrink-0"
            strokeWidth={isAboutActive ? 2.25 : 1.75}
            aria-hidden="true"
          />
          <span className="truncate">About</span>
        </Link>

        {canInstall && (
          <button
            type="button"
            onClick={handleInstallClick}
            className="sidebar-item"
            title="Install Antenna"
          >
            <Download
              className="h-[18px] w-[18px] shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="truncate">Install</span>
          </button>
        )}
      </div>

      <hr className="my-3 border-border" />

      {/* Group 2: Discover & Personal */}
      <div className="flex flex-col gap-0.5" data-sidebar-group="discover">
        <p className="px-3 pb-1.5 font-mono text-[11px] font-medium uppercase tracking-widest text-fg-muted">
          Discover
        </p>

        <button
          type="button"
          onClick={handleSurpriseMe}
          disabled={randomLoading}
          aria-busy={randomLoading}
          title={surpriseTitle}
          className="sidebar-item disabled:cursor-wait disabled:opacity-60"
        >
          {randomLoading ? (
            <Loader2 className="h-[18px] w-[18px] shrink-0 animate-spin" aria-hidden="true" />
          ) : (
            <Dices className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span className="truncate">Surprise Me</span>
        </button>

        <Link
          to="/"
          search={{}}
          onClick={handleRecommendationsClick}
          title="Discover recommended stations"
          className="sidebar-item"
        >
          <Sparkles className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate">Recommendations</span>
        </Link>

        <Link
          to="/globe"
          search={{}}
          onClick={closeMobile}
          aria-current={isGlobeActive ? 'page' : undefined}
          title="Explore stations on the interactive globe"
          className={`sidebar-item ${isGlobeActive ? 'sidebar-item--active' : ''}`}
        >
          <Globe
            className="h-[18px] w-[18px] shrink-0"
            strokeWidth={isGlobeActive ? 2.25 : 1.75}
            aria-hidden="true"
          />
          <span className="truncate">Globe</span>
        </Link>

        <Link
          to="/"
          search={isFavoritesSelected ? {} : { favorites: true }}
          onClick={closeMobile}
          aria-current={isFavoritesSelected ? 'page' : undefined}
          className={`sidebar-item ${isFavoritesSelected ? 'sidebar-item--active' : ''}`}
        >
          <Heart
            className="h-[18px] w-[18px] shrink-0"
            fill={isFavoritesSelected ? 'currentColor' : 'none'}
            strokeWidth={isFavoritesSelected ? 2.25 : 1.75}
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 truncate">Favorites</span>
          {favorites.length > 0 && (
            <span className="font-mono text-[10px] tabular-nums text-fg-muted">
              {favorites.length}
            </span>
          )}
        </Link>

        <Link
          to="/"
          search={isRecentSelected ? {} : { recent: true }}
          onClick={closeMobile}
          aria-current={isRecentSelected ? 'page' : undefined}
          className={`sidebar-item ${isRecentSelected ? 'sidebar-item--active' : ''}`}
        >
          <History
            className="h-[18px] w-[18px] shrink-0"
            strokeWidth={isRecentSelected ? 2.25 : 1.75}
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 truncate">Recently Played</span>
          {history.length > 0 && (
            <span className="font-mono text-[10px] tabular-nums text-fg-muted">
              {history.length}
            </span>
          )}
        </Link>

        {yourCountry && (
          <Link
            to="/"
            search={isYourCountrySelected ? {} : { country: yourCountry }}
            onClick={closeMobile}
            aria-current={isYourCountrySelected ? 'page' : undefined}
            title={`My Country — ${yourCountry}`}
            className={`sidebar-item ${isYourCountrySelected ? 'sidebar-item--active' : ''}`}
          >
            <MapPin
              className="h-[18px] w-[18px] shrink-0"
              strokeWidth={isYourCountrySelected ? 2.25 : 1.75}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1 truncate">My Country</span>
            {yourCountryCode && (
              <span className="rounded-sm border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase tracking-wider text-fg-muted">
                {yourCountryCode}
              </span>
            )}
          </Link>
        )}
      </div>

      <hr className="my-3 border-border" />

      {/* Group 3: Countries Directory & Popular Countries */}
      <div className="flex flex-col gap-0.5" data-sidebar-group="countries">
        <Link
          to="/countries"
          onClick={closeMobile}
          aria-current={isCountriesActive ? 'page' : undefined}
          aria-label="List all countries"
          title={countries.length > 0 ? `List all ${countries.length} countries` : 'List countries'}
          className={`sidebar-item justify-between ${isCountriesActive ? 'sidebar-item--active' : ''}`}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold tracking-tight text-fg">
            <span className="truncate">Countries</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
          </span>
          {countries.length > 0 && (
            <span className="font-mono text-[10px] tabular-nums text-fg-muted">
              {countries.length}
            </span>
          )}
        </Link>

        {isCountriesExpanded && hasMoreCountries && (
          <div className="px-1 py-1.5">
            <div className="relative flex items-center rounded-md border border-border bg-surface px-2.5 focus-within:border-fg">
              <Search className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
              <input
                id={`sidebar-country-filter-${variant}`}
                name={`sidebarCountryFilter-${variant}`}
                type="text"
                value={countryFilter}
                onChange={(e) => setCountryFilter(e.target.value)}
                placeholder="Filter countries..."
                aria-label="Filter countries in menu"
                className="h-9 min-w-0 flex-1 bg-transparent pl-2 text-base text-fg placeholder:text-fg-muted focus:outline-none sm:h-8 sm:text-xs"
              />
              {countryFilter && (
                <button
                  type="button"
                  onClick={() => setCountryFilter('')}
                  aria-label="Clear country filter"
                  className="ml-1 inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg-muted transition-colors hover:text-fg"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        )}

        {visibleCountries.length === 0 && isCountriesExpanded && countryFilter.trim() !== '' ? (
          <p className="px-3 py-2 text-xs text-fg-muted">
            No countries match &ldquo;{countryFilter.trim()}&rdquo;
          </p>
        ) : (
          visibleCountries.map((country) => {
            const isSelected =
              pathname === '/' &&
              !isFavoritesActive &&
              !isRecentActive &&
              activeCountry === country.name
            return (
              <Link
                key={country.name}
                to="/"
                search={isSelected ? {} : { country: country.name }}
                onClick={closeMobile}
                aria-current={isSelected ? 'page' : undefined}
                title={`${country.name} (${country.stationCount.toLocaleString('en-US')})`}
                className={`sidebar-item group ${isSelected ? 'sidebar-item--active' : ''}`}
              >
                <CountryBadge code={country.code} active={isSelected} />
                <span className="min-w-0 flex-1 truncate">{country.name}</span>
                <span className="font-mono text-[10px] tabular-nums text-fg-muted">
                  {country.stationCount.toLocaleString('en-US')}
                </span>
              </Link>
            )
          })
        )}

        {hasMoreCountries && (
          <button
            type="button"
            onClick={handleToggleExpandCountries}
            aria-expanded={isCountriesExpanded}
            className="sidebar-item mt-0.5 text-fg-muted"
          >
            {isCountriesExpanded ? (
              <>
                <ChevronUp className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate">Show less</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate">Show {remainingCountriesCount} more</span>
              </>
            )}
          </button>
        )}
      </div>
    </nav>
  )

  const renderMiniRail = () => (
    <nav aria-label="Main navigation" className="flex flex-col items-center gap-0.5">
      <Link
        to="/"
        search={{}}
        aria-current={isHomeExact ? 'page' : undefined}
        title="Home"
        className={`sidebar-mini-item ${isHomeExact ? 'sidebar-item--active' : ''}`}
      >
        <Home className="h-5 w-5" strokeWidth={isHomeExact ? 2.25 : 1.75} aria-hidden="true" />
        <span>Home</span>
      </Link>

      <Link
        to="/about"
        aria-current={isAboutActive ? 'page' : undefined}
        title="About"
        className={`sidebar-mini-item ${isAboutActive ? 'sidebar-item--active' : ''}`}
      >
        <Info className="h-5 w-5" strokeWidth={isAboutActive ? 2.25 : 1.75} aria-hidden="true" />
        <span>About</span>
      </Link>

      {canInstall && (
        <button
          type="button"
          onClick={handleInstallClick}
          title="Install Antenna"
          className="sidebar-mini-item"
        >
          <Download className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
          <span>Install</span>
        </button>
      )}

      <hr className="my-2 w-10 border-border" />

      <button
        type="button"
        onClick={handleSurpriseMe}
        disabled={randomLoading}
        aria-busy={randomLoading}
        title={surpriseTitle}
        className="sidebar-mini-item disabled:cursor-wait disabled:opacity-60"
      >
        {randomLoading ? (
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
        ) : (
          <Dices className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        )}
        <span>Surprise</span>
      </button>

      <Link
        to="/"
        search={{}}
        onClick={handleRecommendationsClick}
        title="Recommendations"
        className="sidebar-mini-item"
      >
        <Sparkles className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
        <span>For you</span>
      </Link>

      <Link
        to="/globe"
        search={{}}
        aria-current={isGlobeActive ? 'page' : undefined}
        title="Globe"
        className={`sidebar-mini-item ${isGlobeActive ? 'sidebar-item--active' : ''}`}
      >
        <Globe className="h-5 w-5" strokeWidth={isGlobeActive ? 2.25 : 1.75} aria-hidden="true" />
        <span>Globe</span>
      </Link>

      <Link
        to="/"
        search={isFavoritesSelected ? {} : { favorites: true }}
        aria-current={isFavoritesSelected ? 'page' : undefined}
        title="Favorites"
        className={`sidebar-mini-item ${isFavoritesSelected ? 'sidebar-item--active' : ''}`}
      >
        <Heart
          className="h-5 w-5"
          fill={isFavoritesSelected ? 'currentColor' : 'none'}
          strokeWidth={isFavoritesSelected ? 2.25 : 1.75}
          aria-hidden="true"
        />
        <span>Favorites</span>
      </Link>

      <Link
        to="/"
        search={isRecentSelected ? {} : { recent: true }}
        aria-current={isRecentSelected ? 'page' : undefined}
        title="Recently Played"
        className={`sidebar-mini-item ${isRecentSelected ? 'sidebar-item--active' : ''}`}
      >
        <History
          className="h-5 w-5"
          strokeWidth={isRecentSelected ? 2.25 : 1.75}
          aria-hidden="true"
        />
        <span>Recent</span>
      </Link>

      {yourCountry && (
        <Link
          to="/"
          search={isYourCountrySelected ? {} : { country: yourCountry }}
          aria-current={isYourCountrySelected ? 'page' : undefined}
          title={`My Country — ${yourCountry}`}
          className={`sidebar-mini-item ${isYourCountrySelected ? 'sidebar-item--active' : ''}`}
        >
          <MapPin
            className="h-5 w-5"
            strokeWidth={isYourCountrySelected ? 2.25 : 1.75}
            aria-hidden="true"
          />
          <span>Country</span>
        </Link>
      )}

      <hr className="my-2 w-10 border-border" />

      <Link
        to="/countries"
        aria-current={isCountriesActive ? 'page' : undefined}
        title="List all countries"
        className={`sidebar-mini-item ${isCountriesActive ? 'sidebar-item--active' : ''}`}
      >
        <Flag
          className="h-5 w-5"
          strokeWidth={isCountriesActive ? 2.25 : 1.75}
          aria-hidden="true"
        />
        <span>Countries</span>
      </Link>
    </nav>
  )

  return (
    <>
      {/* Desktop persistent sidebar (expanded 288px ↔ collapsed mini-rail 72px) */}
      <aside
        id="app-sidebar"
        data-collapsed={isDesktopCollapsed ? 'true' : 'false'}
        className={`sidebar-scroll sticky top-[var(--header-height)] z-20 hidden h-[calc(100dvh-var(--header-height))] shrink-0 overflow-y-auto border-r border-border bg-bg transition-[width] duration-200 ease-out lg:flex lg:flex-col ${
          isDesktopCollapsed ? 'w-[72px] px-1.5 py-3 pb-6' : 'w-72 px-3 py-3 pb-6'
        }`}
      >
        {isDesktopCollapsed ? renderMiniRail() : renderFullNav('desktop')}
      </aside>

      {/* Mobile & tablet slide-over drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={closeMobile}
            className="sidebar-backdrop fixed inset-0 bg-black/50"
          />

          <div className="sidebar-drawer relative z-10 flex h-full w-64 max-w-[85vw] flex-col border-r border-border bg-bg shadow-2xl">
            <div className="flex h-[var(--header-height)] shrink-0 items-center gap-2 border-b border-border px-3">
              <button
                type="button"
                onClick={closeMobile}
                aria-label="Close navigation menu"
                className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
              <Link
                to="/"
                search={{}}
                onClick={closeMobile}
                className="group flex items-center gap-2 leading-none"
              >
                <img src="/logo/favicon.svg" alt="Antenna logo" className="h-7 w-7 shrink-0" />
                <span className="flex flex-col">
                  <span className="flex items-baseline gap-1.5 font-mono text-base leading-none tracking-tight">
                    <span className="font-bold text-fg">ANTENNA</span>
                    <span className="font-normal text-fg-muted">SHOW</span>
                  </span>
                  <span className="mt-1 font-sans text-[11px] leading-none text-fg-muted transition-colors group-hover:text-fg">
                    {SITE_TAGLINE}
                  </span>
                </span>
              </Link>
            </div>

            <div className="sidebar-scroll flex-1 overflow-y-auto px-3 py-3 pb-10">
              {renderFullNav('mobile')}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
