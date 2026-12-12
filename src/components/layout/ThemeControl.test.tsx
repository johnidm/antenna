// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ThemeControl } from '@/components/layout/ThemeControl'
import { setThemeMode, THEME_STORAGE_KEY } from '@/lib/theme'

vi.stubGlobal('matchMedia', () => ({
  matches: false,
  media: '(prefers-color-scheme: dark)',
  addEventListener: () => {},
  removeEventListener: () => {},
}))

function renderControl() {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => {
    root.render(<ThemeControl />)
  })
  return { container, root }
}

function menuItem(container: HTMLElement, label: string) {
  return Array.from(container.querySelectorAll('button[role="menuitemradio"]')).find((button) =>
    button.textContent?.includes(label),
  ) as HTMLButtonElement | undefined
}

describe('ThemeControl', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.localStorage.clear()
    document.documentElement.className = ''
    document.documentElement.removeAttribute('data-theme')
    setThemeMode('auto')
    ;({ container, root } = renderControl())
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  it('opens the theme menu and applies the selected mode', () => {
    const button = container.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement
    expect(button.getAttribute('aria-label')).toBe('Change theme, currently System')
    expect(container.querySelector('[role="menu"]')).toBeNull()

    act(() => {
      button.click()
    })

    const menu = container.querySelector('[role="menu"]')
    expect(menu).not.toBeNull()
    expect(menuItem(container, 'System')?.getAttribute('aria-checked')).toBe('true')

    act(() => {
      menuItem(container, 'Dark')?.click()
    })

    expect(container.querySelector('[role="menu"]')).toBeNull()
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')
    expect(button.getAttribute('aria-label')).toBe('Change theme, currently Dark')
  })

  it('closes the menu on escape and when clicking outside', () => {
    const button = container.querySelector('button[aria-haspopup="menu"]') as HTMLButtonElement

    act(() => {
      button.click()
    })
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('[role="menu"]')).toBeNull()

    act(() => {
      button.click()
    })
    act(() => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    })
    expect(container.querySelector('[role="menu"]')).toBeNull()
  })
})
