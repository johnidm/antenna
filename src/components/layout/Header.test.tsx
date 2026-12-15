// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    children,
    ...rest
  }: {
    to: string
    children?: ReactNode
    [key: string]: unknown
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
  useRouterState: ({
    select,
  }: {
    select: (state: { location: { pathname: string; search: Record<string, unknown> } }) => unknown
  }) => select({ location: { pathname: '/', search: {} } }),
  useMatch: () => undefined,
}))

vi.mock('@/functions/community.functions', () => ({
  submitStationReport: vi.fn(),
  submitNewStation: vi.fn(),
  submitSuggestion: vi.fn(),
}))

import { Header } from '@/components/layout/Header'
import { SidebarProvider } from '@/components/layout/SidebarContext'
import { SITE_TAGLINE } from '@/config/meta'
import { CommunityDialogProvider } from '@/features/community/CommunityDialogContext'
import { setThemeMode, THEME_STORAGE_KEY } from '@/lib/theme'

describe('Header', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.restoreAllMocks()
    window.localStorage.clear()
    setThemeMode('auto')
  })

  it('renders the brand logo with the project tagline', () => {
    act(() => {
      root.render(
        <CommunityDialogProvider>
          <SidebarProvider>
            <Header />
          </SidebarProvider>
        </CommunityDialogProvider>,
      )
    })

    const homeLink = container.querySelector('a[aria-label="Antenna Home"]')
    expect(homeLink).not.toBeNull()
    expect(homeLink?.textContent).toContain('ANTENNA')
    expect(homeLink?.textContent).toContain('SHOW')
    expect(homeLink?.textContent).toContain(SITE_TAGLINE)
  })

  it('renders the Submit a Station button next to the search box and opens the submission modal', () => {
    act(() => {
      root.render(
        <CommunityDialogProvider>
          <SidebarProvider>
            <Header />
          </SidebarProvider>
        </CommunityDialogProvider>,
      )
    })

    const submitButton = container.querySelector(
      'button[aria-label="Submit a Station"]',
    ) as HTMLButtonElement | null
    expect(submitButton).not.toBeNull()
    expect(submitButton?.textContent).toContain('Submit a Station')
    expect(container.querySelector('[role="dialog"]')).toBeNull()

    act(() => {
      submitButton?.click()
    })

    const dialog = container.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog?.textContent).toContain('Submit a Station')
    expect(dialog?.querySelector('input[name="streamUrl"]')).not.toBeNull()
  })

  it('renders the Have a suggestion? button next to Submit a Station and opens the suggestion modal', () => {
    act(() => {
      root.render(
        <CommunityDialogProvider>
          <SidebarProvider>
            <Header />
          </SidebarProvider>
        </CommunityDialogProvider>,
      )
    })

    const suggestionButton = container.querySelector(
      'button[aria-label="Have a suggestion?"]',
    ) as HTMLButtonElement | null
    expect(suggestionButton).not.toBeNull()
    expect(suggestionButton?.textContent).toContain('Have a suggestion?')

    act(() => {
      suggestionButton?.click()
    })

    const dialog = container.querySelector('[role="dialog"]')
    expect(dialog).not.toBeNull()
    expect(dialog?.textContent).toContain('Have a suggestion?')
    expect(dialog?.querySelector('textarea[name="message"]')).not.toBeNull()
  })

  it('collapses header action buttons into a mobile menu that triggers dialogs and theme changes', () => {
    window.localStorage.clear()
    setThemeMode('auto')

    act(() => {
      root.render(
        <CommunityDialogProvider>
          <SidebarProvider>
            <Header />
          </SidebarProvider>
        </CommunityDialogProvider>,
      )
    })

    const moreButton = container.querySelector(
      'button[aria-label="More actions"]',
    ) as HTMLButtonElement | null
    expect(moreButton).not.toBeNull()
    expect(moreButton?.closest('.sm\\:hidden')).not.toBeNull()

    const desktopSubmit = container.querySelector('button[aria-label="Submit a Station"]')
    expect(desktopSubmit?.closest('.hidden.sm\\:flex')).not.toBeNull()

    // Open mobile menu and click Submit a Station
    act(() => {
      moreButton?.click()
    })
    const menu = container.querySelector('[role="menu"][aria-label="More actions"]')
    expect(menu).not.toBeNull()

    const menuItems = Array.from(menu?.querySelectorAll('button[role="menuitem"]') ?? [])
    const submitMenuItem = menuItems.find((item) =>
      item.textContent?.includes('Submit a Station'),
    ) as HTMLButtonElement | undefined
    expect(submitMenuItem).not.toBeUndefined()

    act(() => {
      submitMenuItem?.click()
    })

    expect(container.querySelector('[role="menu"][aria-label="More actions"]')).toBeNull()
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain('Submit a Station')

    // Close dialog via Escape, reopen mobile menu, and click Have a suggestion?
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    act(() => {
      moreButton?.click()
    })

    const suggestionMenuItem = Array.from(
      container.querySelectorAll(
        '[role="menu"][aria-label="More actions"] button[role="menuitem"]',
      ),
    ).find((item) => item.textContent?.includes('Have a suggestion?')) as
      | HTMLButtonElement
      | undefined
    expect(suggestionMenuItem).not.toBeUndefined()

    act(() => {
      suggestionMenuItem?.click()
    })
    expect(container.querySelector('[role="dialog"]')?.textContent).toContain('Have a suggestion?')

    // Close dialog, reopen mobile menu, and switch theme to Dark
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    act(() => {
      moreButton?.click()
    })

    const darkThemeItem = Array.from(
      container.querySelectorAll(
        '[role="menu"][aria-label="More actions"] button[role="menuitemradio"]',
      ),
    ).find((item) => item.textContent?.includes('Dark')) as HTMLButtonElement | undefined
    expect(darkThemeItem).not.toBeUndefined()
    expect(darkThemeItem?.getAttribute('aria-checked')).toBe('false')

    act(() => {
      darkThemeItem?.click()
    })

    act(() => {
      moreButton?.click()
    })
    const checkedItems = Array.from(
      container.querySelectorAll('[role="menuitemradio"][aria-checked="true"]'),
    )
    expect(checkedItems).toHaveLength(1)
    expect(checkedItems[0]?.textContent).toContain('Dark')
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })

    expect(container.querySelector('[role="menu"][aria-label="More actions"]')).toBeNull()
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
  })

  it('closes the mobile menu on escape and outside click', () => {
    act(() => {
      root.render(
        <CommunityDialogProvider>
          <SidebarProvider>
            <Header />
          </SidebarProvider>
        </CommunityDialogProvider>,
      )
    })

    const moreButton = container.querySelector(
      'button[aria-label="More actions"]',
    ) as HTMLButtonElement

    act(() => {
      moreButton.click()
    })
    expect(container.querySelector('[role="menu"][aria-label="More actions"]')).not.toBeNull()

    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('[role="menu"][aria-label="More actions"]')).toBeNull()

    act(() => {
      moreButton.click()
    })
    act(() => {
      document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))
    })
    expect(container.querySelector('[role="menu"][aria-label="More actions"]')).toBeNull()
  })
})
