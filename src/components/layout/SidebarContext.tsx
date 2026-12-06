import { useRouterState } from '@tanstack/react-router'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'

export const SIDEBAR_STORAGE_KEY = 'antenna:sidebar-collapsed'
const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)'

// useLayoutEffect warns ("does nothing on the server") during SSR; fall back to
// useEffect there since this effect only reads client-only window/localStorage state.
const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

type SidebarContextValue = {
  isDesktop: boolean
  isDesktopCollapsed: boolean
  isMobileOpen: boolean
  toggleSidebar: () => void
  closeMobile: () => void
}

const SidebarContext = createContext<SidebarContextValue | null>(null)

function isDesktopViewport(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches
}

function readStoredCollapsed(): boolean {
  if (typeof window === 'undefined') return false
  try {
    const raw = window.localStorage.getItem(SIDEBAR_STORAGE_KEY)
    return raw === '1' || raw === 'true'
  } catch {
    return false
  }
}

function writeStoredCollapsed(collapsed: boolean): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0')
  } catch {
    // Ignore storage write failures (private mode / quota)
  }
}

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [isDesktop, setIsDesktop] = useState(false)
  const [isDesktopCollapsed, setIsDesktopCollapsed] = useState(false)
  const [isMobileOpen, setIsMobileOpen] = useState(false)
  const locationKey = useRouterState({
    select: (state) => `${state.location.pathname}${state.location.searchStr}`,
  })
  const prevLocationKeyRef = useRef(locationKey)

  // useLayoutEffect (not useEffect) so the desktop/mobile toggle semantics are
  // correct before the browser paints, instead of flashing the SSR default for a frame.
  useIsomorphicLayoutEffect(() => {
    setIsDesktop(isDesktopViewport())
    setIsDesktopCollapsed(readStoredCollapsed())
  }, [])

  const closeMobile = useCallback(() => {
    setIsMobileOpen(false)
  }, [])

  const toggleSidebar = useCallback(() => {
    if (isDesktopViewport()) {
      setIsDesktopCollapsed((prev) => {
        const next = !prev
        writeStoredCollapsed(next)
        return next
      })
      return
    }
    setIsMobileOpen((prev) => !prev)
  }, [])

  // Close mobile drawer whenever navigation occurs
  useEffect(() => {
    if (prevLocationKeyRef.current !== locationKey) {
      prevLocationKeyRef.current = locationKey
      setIsMobileOpen(false)
    }
  }, [locationKey])

  // Close mobile drawer on Escape key and lock background body scroll while open
  useEffect(() => {
    if (!isMobileOpen) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileOpen(false)
      }
    }

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', handleKeyDown)

    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [isMobileOpen])

  // Track desktop breakpoint and close mobile drawer if viewport expands to desktop
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY)
    const handleChange = (event: MediaQueryListEvent) => {
      setIsDesktop(event.matches)
      if (event.matches) {
        setIsMobileOpen(false)
      }
    }
    mediaQuery.addEventListener('change', handleChange)
    return () => {
      mediaQuery.removeEventListener('change', handleChange)
    }
  }, [])

  return (
    <SidebarContext.Provider
      value={{
        isDesktop,
        isDesktopCollapsed,
        isMobileOpen,
        toggleSidebar,
        closeMobile,
      }}
    >
      {children}
    </SidebarContext.Provider>
  )
}

export function useOptionalSidebar(): SidebarContextValue | null {
  return useContext(SidebarContext)
}

export function useSidebar(): SidebarContextValue {
  const ctx = useContext(SidebarContext)
  if (!ctx) {
    throw new Error('useSidebar must be used within a SidebarProvider')
  }
  return ctx
}
