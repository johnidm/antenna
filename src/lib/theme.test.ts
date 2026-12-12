// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyTheme,
  getThemeSnapshot,
  readStoredTheme,
  resolveTheme,
  setThemeMode,
  subscribeTheme,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
} from '@/lib/theme'

type MediaListener = (event: MediaQueryListEvent) => void

const media = {
  matches: false,
  media: '(prefers-color-scheme: dark)',
  listeners: new Set<MediaListener>(),
  addEventListener(type: string, listener: MediaListener) {
    if (type === 'change') this.listeners.add(listener)
  },
  removeEventListener(type: string, listener: MediaListener) {
    if (type === 'change') this.listeners.delete(listener)
  },
  dispatch(matches: boolean) {
    this.matches = matches
    for (const listener of this.listeners) {
      listener({ matches } as MediaQueryListEvent)
    }
  },
}

function domTheme() {
  const root = document.documentElement
  return {
    className: root.className,
    dataTheme: root.getAttribute('data-theme'),
    colorScheme: root.style.colorScheme,
  }
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => media)
  media.matches = false
  window.localStorage.clear()
  document.documentElement.className = ''
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.style.colorScheme = ''
  setThemeMode('auto')
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('theme', () => {
  it('treats a missing or invalid stored value as system', () => {
    window.localStorage.removeItem(THEME_STORAGE_KEY)
    expect(readStoredTheme()).toBe('auto')
    window.localStorage.setItem(THEME_STORAGE_KEY, 'sepia')
    expect(readStoredTheme()).toBe('auto')
  })

  it('resolves system mode from the color scheme preference', () => {
    expect(resolveTheme('auto', false)).toBe('light')
    expect(resolveTheme('auto', true)).toBe('dark')
    expect(resolveTheme('dark', false)).toBe('dark')
    expect(resolveTheme('light', true)).toBe('light')
  })

  it('saves the choice and paints the document', () => {
    setThemeMode('dark')

    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(getThemeSnapshot()).toEqual({ mode: 'dark', resolved: 'dark' })
    expect(domTheme()).toEqual({
      className: 'dark',
      dataTheme: 'dark',
      colorScheme: 'dark',
    })
  })

  it('follows the system scheme in auto mode and keeps an explicit choice', () => {
    const unsubscribe = subscribeTheme(() => {})
    media.dispatch(true)

    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false)
    expect(getThemeSnapshot().resolved).toBe('dark')

    setThemeMode('light')
    media.dispatch(true)

    expect(document.documentElement.classList.contains('dark')).toBe(false)
    expect(document.documentElement.classList.contains('light')).toBe(true)
    expect(getThemeSnapshot()).toEqual({ mode: 'light', resolved: 'light' })
    unsubscribe()
  })

  it('applies a theme changed in another tab', () => {
    subscribeTheme(() => {})
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_STORAGE_KEY, newValue: 'dark' }))

    expect(getThemeSnapshot().mode).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
  })

  it('matches the boot script for every mode and system preference', () => {
    for (const mode of ['light', 'dark', 'auto'] as const) {
      for (const prefersDark of [false, true]) {
        media.matches = prefersDark
        window.localStorage.setItem(THEME_STORAGE_KEY, mode)
        document.documentElement.className = ''
        document.documentElement.removeAttribute('data-theme')
        document.documentElement.style.colorScheme = ''

        new Function(THEME_INIT_SCRIPT)()
        const fromScript = domTheme()

        document.documentElement.className = ''
        document.documentElement.removeAttribute('data-theme')
        document.documentElement.style.colorScheme = ''
        applyTheme(mode)

        expect(domTheme()).toEqual(fromScript)
      }
    }
  })
})
