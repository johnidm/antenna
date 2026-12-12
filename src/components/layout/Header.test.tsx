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
  getStationExtractionAvailability: vi.fn().mockResolvedValue({ available: false }),
}))

import { Header } from '@/components/layout/Header'
import { SidebarProvider } from '@/components/layout/SidebarContext'
import { SITE_TAGLINE } from '@/config/meta'
import { CommunityDialogProvider } from '@/features/community/CommunityDialogContext'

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
})
