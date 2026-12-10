// @vitest-environment jsdom
import { act, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CountrySummary } from '@/domain/station'

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params: routeParams,
    search,
    children,
    ...rest
  }: {
    to: string
    params?: Record<string, string>
    search?: Record<string, unknown>
    children?: ReactNode
    [key: string]: unknown
  }) => {
    const params = new URLSearchParams()
    if (search) {
      for (const [key, value] of Object.entries(search)) {
        if (value !== undefined) params.set(key, String(value))
      }
    }
    const qs = params.toString()
    const path = to.replace('$code', routeParams?.code ?? '')
    return (
      <a href={qs ? `${path}?${qs}` : path} {...rest}>
        {children}
      </a>
    )
  },
}))

import { CountriesDirectory } from '@/features/stations/components/CountriesDirectory'

const COUNTRIES: CountrySummary[] = [
  { name: 'The United States Of America', code: 'US', stationCount: 4529 },
  { name: 'Germany', code: 'DE', stationCount: 3308 },
  { name: 'Brazil', code: 'BR', stationCount: 980 },
  { name: 'Argentina', code: 'AR', stationCount: 412 },
]

function setInputValue(input: HTMLInputElement, value: string) {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('CountriesDirectory', () => {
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
  })

  it('renders countries ordered by popularity by default and toggles to A–Z sorting', () => {
    act(() => {
      root.render(<CountriesDirectory countries={COUNTRIES} />)
    })

    const getCardNames = () =>
      Array.from(container.querySelectorAll('ul li a')).map((a) =>
        a.querySelector('span.truncate')?.textContent?.trim(),
      )

    expect(getCardNames()).toEqual([
      'The United States Of America',
      'Germany',
      'Brazil',
      'Argentina',
    ])

    const alphaButton = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'A–Z',
    ) as HTMLButtonElement

    act(() => {
      alphaButton.click()
    })

    expect(alphaButton.getAttribute('aria-pressed')).toBe('true')
    expect(getCardNames()).toEqual([
      'Argentina',
      'Brazil',
      'Germany',
      'The United States Of America',
    ])
  })

  it('filters countries by name or ISO code and shows clearable empty state', () => {
    act(() => {
      root.render(<CountriesDirectory countries={COUNTRIES} />)
    })

    const input = container.querySelector(
      'input[aria-label="Filter countries"]',
    ) as HTMLInputElement

    // Filter by ISO code
    act(() => {
      setInputValue(input, 'br')
    })

    const linksByCode = Array.from(container.querySelectorAll('ul li a'))
    expect(linksByCode).toHaveLength(1)
    expect(linksByCode[0]?.getAttribute('href')).toBe('/countries/br')

    // Filter with no matches -> empty state + clear button
    act(() => {
      setInputValue(input, 'atlantis')
    })

    expect(container.querySelectorAll('ul li a')).toHaveLength(0)
    expect(container.textContent).toContain('No countries match "atlantis"')

    const clearBtn = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'Clear filter',
    ) as HTMLButtonElement

    act(() => {
      clearBtn.click()
    })

    expect(container.querySelectorAll('ul li a')).toHaveLength(4)
  })
})
