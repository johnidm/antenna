import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { Download, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useInstallPrompt } from '@/features/pwa/useInstallPrompt'

const DEBOUNCE_MS = 400

export default function Header() {
  const navigate = useNavigate()
  const { canInstall, promptInstall } = useInstallPrompt()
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
          const prevCountry =
            pathname === '/' && !prevFavorites && typeof prev.country === 'string'
              ? prev.country
              : undefined
          const prevTag =
            pathname === '/' && !prevFavorites && typeof prev.tag === 'string'
              ? prev.tag
              : undefined
          return {
            ...(prevFavorites ? { favorites: true as const } : {}),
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
    <header className="sticky top-0 z-50 border-b border-border bg-bg/90 backdrop-blur-md">
      <nav className="mx-auto flex h-16 w-full max-w-7xl items-center gap-2 px-3 sm:h-20 sm:gap-4 sm:px-6 lg:h-24 lg:gap-6">
        <div className="flex shrink-0 items-center">
          <Link
            to="/"
            search={{}}
            className="flex items-center gap-1.5 font-mono leading-none sm:gap-2.5"
          >
            <img
              src="/logo/favicon.svg"
              alt="Antenna logo"
              className="h-6 w-6 shrink-0 sm:h-7 sm:w-7 lg:h-8 lg:w-8"
            />
            <span className="text-base font-bold tracking-tight text-fg sm:text-lg lg:text-xl">
              ANTENNA
            </span>
            <span className="hidden text-base font-normal tracking-tight text-fg-muted sm:inline sm:text-lg lg:text-xl">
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
          <div className="relative flex h-10 w-full max-w-2xl items-center rounded-full border border-border bg-surface pl-4 pr-1 transition-colors focus-within:border-fg sm:h-12 sm:pl-5 sm:pr-1.5 lg:h-14 lg:pl-6">
            <Search className="h-4 w-4 shrink-0 text-fg-muted sm:h-5 sm:w-5" aria-hidden="true" />
            <input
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
              className="flex h-9 w-12 shrink-0 items-center justify-center rounded-full border border-border bg-surface-2 text-fg-muted transition-colors hover:border-fg hover:text-fg sm:h-9 sm:w-14 lg:h-11 lg:w-16"
            >
              <Search className="h-4 w-4 sm:h-5 sm:w-5" />
            </button>
          </div>
        </form>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2 lg:gap-3">
          <Link
            to="/"
            search={{}}
            className="inline-flex h-10 items-center rounded-full px-2 font-mono text-[11px] uppercase tracking-widest text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg sm:px-3 sm:text-xs lg:h-12 lg:px-5 lg:text-sm"
            activeProps={{ className: 'text-fg bg-surface-2' }}
            activeOptions={{ exact: true }}
          >
            Home
          </Link>

          <Link
            to="/about"
            className="inline-flex h-10 items-center rounded-full px-2 font-mono text-[11px] uppercase tracking-widest text-fg-muted transition-colors hover:bg-surface-2 hover:text-fg sm:px-3 sm:text-xs lg:h-12 lg:px-5 lg:text-sm"
            activeProps={{ className: 'text-fg bg-surface-2' }}
          >
            About
          </Link>

          {canInstall && (
            <button
              type="button"
              onClick={() => {
                void promptInstall()
              }}
              aria-label="Install Antenna"
              title="Install Antenna"
              className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2.5 font-mono text-[11px] uppercase tracking-widest text-fg transition-colors hover:border-fg sm:px-3.5 sm:text-xs lg:h-12 lg:px-5 lg:text-sm"
            >
              <Download className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Install</span>
            </button>
          )}
        </div>
      </nav>
    </header>
  )
}
