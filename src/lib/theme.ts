export type ThemeMode = 'light' | 'dark' | 'auto'
type ResolvedTheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'theme'

type ThemeSnapshot = {
  mode: ThemeMode
  resolved: ResolvedTheme
}

const SERVER_SNAPSHOT: ThemeSnapshot = Object.freeze({
  mode: 'auto',
  resolved: 'light',
})

/**
 * Runs before paint. Must stay behaviorally identical to `applyTheme`.
 * `auto` follows the system scheme and leaves `data-theme` unset.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var stored=window.localStorage.getItem('${THEME_STORAGE_KEY}');var mode=(stored==='light'||stored==='dark'||stored==='auto')?stored:'auto';var prefersDark=window.matchMedia('(prefers-color-scheme: dark)').matches;var resolved=mode==='auto'?(prefersDark?'dark':'light'):mode;var root=document.documentElement;root.classList.remove('light','dark');root.classList.add(resolved);if(mode==='auto'){root.removeAttribute('data-theme')}else{root.setAttribute('data-theme',mode)}root.style.colorScheme=resolved;}catch(e){}})();`

const listeners = new Set<() => void>()
let snapshot: ThemeSnapshot = SERVER_SNAPSHOT
let hydrated = false
let listening = false
let mediaQuery: MediaQueryList | null = null

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark' || value === 'auto'
}

export function isDarkMode(): boolean {
  return typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
}

export function readStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'auto'
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY)
    return isThemeMode(stored) ? stored : 'auto'
  } catch {
    return 'auto'
  }
}

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): ResolvedTheme {
  if (mode === 'auto') return prefersDark ? 'dark' : 'light'
  return mode
}

function readPrefersDark(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  } catch {
    return false
  }
}

export function applyTheme(mode: ThemeMode): ResolvedTheme {
  const resolved = resolveTheme(mode, readPrefersDark())
  const root = document.documentElement
  root.classList.remove('light', 'dark')
  root.classList.add(resolved)
  if (mode === 'auto') {
    root.removeAttribute('data-theme')
  } else {
    root.setAttribute('data-theme', mode)
  }
  root.style.colorScheme = resolved
  return resolved
}

function commit(next: ThemeSnapshot): void {
  if (snapshot.mode === next.mode && snapshot.resolved === next.resolved) return
  snapshot = next
  for (const listener of listeners) {
    listener()
  }
}

function ensureHydrated(): void {
  if (hydrated || typeof window === 'undefined') return
  hydrated = true
  const mode = readStoredTheme()
  snapshot = { mode, resolved: resolveTheme(mode, readPrefersDark()) }
}

function handleMediaChange(): void {
  const mode = hydrated ? snapshot.mode : readStoredTheme()
  if (mode !== 'auto') return
  const resolved = applyTheme('auto')
  hydrated = true
  commit({ mode: 'auto', resolved })
}

function handleStorage(event: StorageEvent): void {
  if (event.key !== null && event.key !== THEME_STORAGE_KEY) return
  const mode = readStoredTheme()
  const resolved = applyTheme(mode)
  hydrated = true
  commit({ mode, resolved })
}

function ensureListening(): void {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener('storage', handleStorage)
  if (typeof window.matchMedia !== 'function') return
  try {
    mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
    mediaQuery.addEventListener('change', handleMediaChange)
  } catch {
    mediaQuery = null
  }
}

export function setThemeMode(mode: ThemeMode): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode)
  } catch {
    // Storage can be unavailable; the choice still applies for this view.
  }
  hydrated = true
  ensureListening()
  commit({ mode, resolved: applyTheme(mode) })
}

export function subscribeTheme(listener: () => void): () => void {
  ensureHydrated()
  ensureListening()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getThemeSnapshot(): ThemeSnapshot {
  ensureHydrated()
  return snapshot
}

export function getThemeServerSnapshot(): ThemeSnapshot {
  return SERVER_SNAPSHOT
}
