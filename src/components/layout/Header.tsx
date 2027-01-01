import { Link, useNavigate, useRouterState } from '@tanstack/react-router'
import { Menu, MessageSquarePlus, Plus, Search } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { HeaderMobileMenu } from '@/components/layout/HeaderMobileMenu'
import { useSidebar } from '@/components/layout/SidebarContext'
import { ThemeControl } from '@/components/layout/ThemeControl'
import { Github } from '@/components/ui/BrandIcons'
import { LINKS } from '@/config/links'
import { SITE_TAGLINE } from '@/config/meta'
import { useOptionalCommunityDialog } from '@/features/community/CommunityDialogContext'
import { searchAfterTyping, toBrowseView } from '@/features/stations/browse-view'

const DEBOUNCE_MS = 400

export function Header() {
  const navigate = useNavigate()
  const { isDesktop, isDesktopCollapsed, isMobileOpen, toggleSidebar } = useSidebar()
  const communityDialog = useOptionalCommunityDialog()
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
          // Views belong to Home: a search from another page starts from nothing.
          return searchAfterTyping(toBrowseView(pathname === '/' ? prev : {}), trimmed)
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
      <div className="flex h-full w-full items-center gap-1.5 px-2.5 sm:gap-4 sm:px-4">
        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label="Toggle navigation menu"
            aria-controls="app-sidebar"
            aria-expanded={isDesktop ? !isDesktopCollapsed : isMobileOpen}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full text-fg transition-colors hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>

          <Link
            to="/"
            search={{}}
            aria-label="Antenna Home"
            className="group flex h-11 items-center gap-2 leading-none"
          >
            <img
              src="/logo/favicon.svg"
              alt="Antenna logo"
              className="h-7 w-7 shrink-0 sm:h-8 sm:w-8"
            />
            <span className="hidden sm:flex sm:flex-col">
              <span className="flex items-baseline gap-1.5 font-mono text-base leading-none tracking-tight sm:text-lg">
                <span className="font-bold text-fg">ANTENNA</span>
                <span className="font-normal text-fg-muted">SHOW</span>
              </span>
              <span className="mt-1 font-sans text-[11px] leading-none text-fg-muted transition-colors group-hover:text-fg">
                {SITE_TAGLINE}
              </span>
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
          <div className="relative flex h-11 w-full max-w-2xl items-center rounded-full border border-border bg-surface pl-3.5 pr-1 transition-colors focus-within:border-fg sm:h-11 sm:pl-5 sm:pr-1.5">
            <Search className="hidden h-4 w-4 shrink-0 text-fg-muted sm:block" aria-hidden="true" />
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
              className="h-full min-w-0 flex-1 bg-transparent text-base text-fg placeholder:text-fg-muted focus:outline-none sm:ml-3"
              aria-label="Search"
            />
            <button
              type="submit"
              aria-label="Submit search"
              className="ml-1 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-surface-2 text-fg-muted transition-colors hover:border-fg hover:text-fg sm:ml-0 sm:h-8 sm:w-14"
            >
              <Search className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </form>

        <div className="flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
          <div className="hidden sm:flex sm:items-center sm:gap-2">
            <button
              type="button"
              onClick={() => communityDialog?.openSuggestionDialog()}
              aria-label="Have a suggestion?"
              title="Have a suggestion?"
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-border bg-surface font-mono text-xs text-fg transition-colors hover:border-fg hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35 sm:h-11 sm:w-11 lg:w-auto lg:px-3.5"
            >
              <MessageSquarePlus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden whitespace-nowrap lg:inline">Have a suggestion?</span>
            </button>

            <button
              type="button"
              onClick={() => communityDialog?.openSubmitStationDialog()}
              aria-label="Submit a Station"
              title="Submit a Station"
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-border bg-surface font-mono text-xs text-fg transition-colors hover:border-fg hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35 sm:h-11 sm:w-11 md:w-auto md:px-3.5"
            >
              <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden whitespace-nowrap md:inline">Submit a Station</span>
            </button>

            <a
              href={LINKS.github}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Star Antenna on GitHub"
              title="Star Antenna on GitHub"
              className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-fg transition-colors hover:border-fg hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
            >
              <Github className="h-4 w-4" />
            </a>

            <ThemeControl />
          </div>

          <div className="sm:hidden">
            <HeaderMobileMenu />
          </div>
        </div>
      </div>
    </header>
  )
}
