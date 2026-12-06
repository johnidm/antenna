import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { Menu, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useSidebar } from '@/components/layout/SidebarContext'

const DEBOUNCE_MS = 400

export function Header() {
  const navigate = useNavigate()
  const { isDesktop, isDesktopCollapsed, isMobileOpen, toggleSidebar } = useSidebar()
  const { pathname, urlQuery } = useRouterState({
    select: (state) => {
      const search = state.location.search as Record<string, unknown>
      return {
        pathname: state.location.pathname,
        urlQuery: typeof search.q === 'string' ? search.q : '',
      }
    },
  })

  const [query, setQuery] = useState(urlQuery)
  const isDirtyRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  // Sync input when URL search changes externally (navigation, back/forward, clearing filters)
  useEffect(() => {
    isDirtyRef.current = false
    clearTimer()
    setQuery(urlQuery)
  }, [urlQuery, clearTimer])

  const commitSearch = useCallback(
    (rawValue: string, replace: boolean) => {
      const trimmed = rawValue.trim()
      if (pathname !== '/' && !trimmed) return

      void navigate({
        to: '/',
        search: (prev) => {
          if (trimmed) {
            return { q: trimmed }
          }

          const prevFavorites = pathname === '/' && prev.favorites === true ? true : undefined
          const prevRecent =
            pathname === '/' && !prevFavorites && prev.recent === true ? true : undefined
          const prevCountry =
            pathname === '/' && !prevFavorites && !prevRecent && typeof prev.country === 'string'
              ? prev.country
              : undefined
          const prevTag =
            pathname === '/' && !prevFavorites && !prevRecent && typeof prev.tag === 'string'
              ? prev.tag
              : undefined
          return {
            ...(prevFavorites ? { favorites: true as const } : {}),
            ...(prevRecent ? { recent: true as const } : {}),
            ...(prevCountry ? { country: prevCountry } : {}),
            ...(prevTag ? { tag: prevTag } : {}),
          }
        },
        replace,
      })
    },
    [navigate, pathname],
  )

  useEffect(() => {
    if (!isDirtyRef.current) return
    clearTimer()
    timerRef.current = setTimeout(() => {
      isDirtyRef.current = false
      timerRef.current = null
      commitSearch(query, pathname === '/')
    }, DEBOUNCE_MS)
    return clearTimer
  }, [query, pathname, commitSearch, clearTimer])

  return (
    <header className="sticky top-0 z-30 h-[var(--header-height)] shrink-0 border-b border-border bg-bg/90 backdrop-blur-md">
      <div className="flex h-full w-full items-center gap-2 px-3 sm:gap-4 sm:px-4">
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Toggle navigation menu"
            aria-controls="app-sidebar"
            aria-expanded={isDesktop ? !isDesktopCollapsed : isMobileOpen}
            className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <Link
            to="/"
            search={{}}
            className="flex items-center gap-1.5 font-mono leading-none sm:gap-2"
          >
            <img
              src="/logo/favicon.svg"
              alt="Antenna logo"
              className="h-6 w-6 shrink-0 sm:h-7 sm:w-7"
            />
            <span className="text-base font-bold tracking-tight text-fg sm:text-lg">ANTENNA</span>
            <span className="hidden text-base font-normal tracking-tight text-fg-muted sm:inline sm:text-lg">
              SHOW
            </span>
          </Link>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            clearTimer()
            isDirtyRef.current = false
            commitSearch(query, false)
          }}
          className="flex min-w-0 flex-1 justify-center"
        >
          <div className="relative flex h-10 w-full max-w-2xl items-center rounded-full border border-border bg-surface pl-4 pr-1 transition-colors focus-within:border-fg sm:h-11 sm:pl-5 sm:pr-1.5">
            <Search className="h-4 w-4 shrink-0 text-fg-muted" aria-hidden="true" />
            <input
              id="header-search"
              name="q"
              type="text"
              value={query}
              onChange={(e) => {
                isDirtyRef.current = true
                setQuery(e.target.value)
              }}
              placeholder="Search stations..."
              className="ml-2 min-w-0 flex-1 bg-transparent text-sm text-fg placeholder:text-fg-muted focus:outline-none sm:ml-3 sm:text-base"
              aria-label="Search"
            />
            <button
              type="submit"
              aria-label="Submit search"
              className="flex h-8 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-surface-2 text-fg-muted transition-colors hover:border-fg hover:text-fg sm:h-8 sm:w-14"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
        </form>

        {/* Optical balance spacer on desktop to keep search centered */}
        <div aria-hidden="true" className="hidden w-44 shrink-0 lg:block" />
      </div>
    </header>
  )
}
