// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { homeMatchState, fetchUserCountryMock } = vi.hoisted(() => ({
  homeMatchState: {
    yourCountry: undefined as string | null | undefined,
  },
  fetchUserCountryMock: vi.fn<() => Promise<string | null>>(),
}))

vi.mock('@tanstack/react-router', () => ({
  useMatch: () => homeMatchState.yourCountry,
}))

vi.mock('@/server/functions/stations.fn', () => ({
  fetchUserCountry: fetchUserCountryMock,
}))

import { resetUserCountryStore, useUserCountry } from '@/features/stations/useUserCountry'

function Probe() {
  const country = useUserCountry()
  return <div data-testid="country">{country ?? 'none'}</div>
}

describe('useUserCountry', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    homeMatchState.yourCountry = undefined
    fetchUserCountryMock.mockReset()
    resetUserCountryStore()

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

  it('uses home route SSR loader data immediately without issuing an extra RPC', () => {
    homeMatchState.yourCountry = 'Brazil'

    act(() => {
      root.render(<Probe />)
    })

    expect(container.querySelector('[data-testid="country"]')?.textContent).toBe('Brazil')
    expect(fetchUserCountryMock).not.toHaveBeenCalled()

    // Navigating away to a publicly cached route keeps the cached value without refetching
    homeMatchState.yourCountry = undefined
    act(() => {
      root.render(<Probe />)
    })

    expect(container.querySelector('[data-testid="country"]')?.textContent).toBe('Brazil')
    expect(fetchUserCountryMock).not.toHaveBeenCalled()
  })

  it('fetches once client-side on non-home routes and degrades gracefully on errors', async () => {
    fetchUserCountryMock.mockResolvedValueOnce('Germany')

    await act(async () => {
      root.render(<Probe />)
      await Promise.resolve()
    })

    expect(fetchUserCountryMock).toHaveBeenCalledTimes(1)
    expect(container.querySelector('[data-testid="country"]')?.textContent).toBe('Germany')

    // Re-rendering does not trigger another fetch
    await act(async () => {
      root.render(<Probe />)
      await Promise.resolve()
    })
    expect(fetchUserCountryMock).toHaveBeenCalledTimes(1)

    // Reset and test failure fallback
    act(() => {
      resetUserCountryStore()
    })
    fetchUserCountryMock.mockRejectedValueOnce(new Error('network'))

    await act(async () => {
      root.render(<Probe />)
      await Promise.resolve()
    })

    expect(container.querySelector('[data-testid="country"]')?.textContent).toBe('none')
  })
})
