// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, hydrateRoot, type Root } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StationAvatar } from '@/features/stations/components/StationAvatar'

function setImageMetrics(
  img: HTMLImageElement,
  metrics: {
    complete?: boolean
    naturalWidth?: number
    naturalHeight?: number
    currentSrc?: string
  },
) {
  if (metrics.complete !== undefined) {
    Object.defineProperty(img, 'complete', { value: metrics.complete, configurable: true })
  }
  if (metrics.naturalWidth !== undefined) {
    Object.defineProperty(img, 'naturalWidth', {
      value: metrics.naturalWidth,
      configurable: true,
    })
  }
  if (metrics.naturalHeight !== undefined) {
    Object.defineProperty(img, 'naturalHeight', {
      value: metrics.naturalHeight,
      configurable: true,
    })
  }
  if (metrics.currentSrc !== undefined) {
    Object.defineProperty(img, 'currentSrc', {
      value: metrics.currentSrc,
      configurable: true,
    })
  }
}

describe('StationAvatar', () => {
  let container: HTMLDivElement
  let root: Root | null

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    root = null
  })

  afterEach(() => {
    if (root) {
      const currentRoot = root
      act(() => {
        currentRoot.unmount()
      })
      root = null
    }
    container.remove()
    vi.restoreAllMocks()
  })

  it('renders generated logo with no <img> when logoUrl is missing or whitespace', () => {
    root = createRoot(container)
    act(() => {
      root?.render(<StationAvatar stationId="st-1" stationName="Radio Caprice" logoUrl={null} />)
    })

    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.textContent).toBe('R')

    act(() => {
      root?.render(<StationAvatar stationId="st-1" stationName="Radio Caprice" logoUrl="   " />)
    })

    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('svg')).not.toBeNull()
  })

  it('rejects invalid or non-HTTP logo URLs without rendering an <img>', () => {
    root = createRoot(container)

    for (const invalidUrl of [
      'r',
      'javascript:alert(1)',
      'data:image/png;base64,iVBORw0KGgo=',
      '/relative/logo.png',
    ]) {
      act(() => {
        root?.render(<StationAvatar stationId="st-2" stationName="Jazz" logoUrl={invalidUrl} />)
      })

      expect(container.querySelector('img')).toBeNull()
      expect(container.querySelector('svg')).not.toBeNull()
      expect(container.textContent).toBe('J')
    }
  })

  it('shows generated logo while loading, then reveals <img> and unmounts fallback on valid load', () => {
    root = createRoot(container)
    act(() => {
      root?.render(
        <StationAvatar
          stationId="st-3"
          stationName="95.1 ZZO"
          logoUrl="https://cdn.example.com/zzo.png"
        />,
      )
    })

    const img = container.querySelector('img') as HTMLImageElement | null
    expect(img).not.toBeNull()
    expect(img?.getAttribute('loading')).toBe('lazy')
    expect(img?.getAttribute('decoding')).toBe('async')
    expect(img?.getAttribute('referrerpolicy')).toBe('no-referrer')
    expect(img?.className).toContain('opacity-0')
    expect(img?.className).toContain('pointer-events-none')
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.textContent).toBe('9')

    setImageMetrics(img as HTMLImageElement, {
      complete: true,
      naturalWidth: 180,
      naturalHeight: 180,
    })

    act(() => {
      img?.dispatchEvent(new Event('load'))
    })

    const loadedImg = container.querySelector('img')
    expect(loadedImg).not.toBeNull()
    expect(loadedImg?.className).toContain('opacity-100')
    expect(loadedImg?.className).not.toContain('opacity-0')
    expect(container.querySelector('svg')).toBeNull()
  })

  it('unmounts <img> and keeps generated logo when error fires', () => {
    root = createRoot(container)
    act(() => {
      root?.render(
        <StationAvatar
          stationId="st-sub"
          stationName="Sub.fm"
          logoUrl="https://www.sub.fm/wp-content/uploads/2017/07/cropped-black-sub-180x180.png"
        />,
      )
    })

    const img = container.querySelector('img')
    expect(img).not.toBeNull()

    act(() => {
      img?.dispatchEvent(new Event('error'))
    })

    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.textContent).toBe('S')
  })

  it('falls back to generated logo when load event reports zero dimensions', () => {
    root = createRoot(container)
    act(() => {
      root?.render(
        <StationAvatar
          stationId="st-zero"
          stationName="Zero FM"
          logoUrl="https://cdn.example.com/empty.svg"
        />,
      )
    })

    const img = container.querySelector('img') as HTMLImageElement
    setImageMetrics(img, { complete: true, naturalWidth: 0, naturalHeight: 0 })

    act(() => {
      img.dispatchEvent(new Event('load'))
    })

    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.textContent).toBe('Z')
  })

  it('recovers from SSR pre-hydration image failure when browser missed onError', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const brokenUrl = 'https://www.sub.fm/wp-content/uploads/2017/07/cropped-black-sub-180x180.png'
    const element = <StationAvatar stationId="st-sub" stationName="Sub.fm" logoUrl={brokenUrl} />

    container.innerHTML = renderToString(element)

    // In SSR HTML before hydration, generated avatar is visible and <img> is hidden
    const ssrImg = container.querySelector('img') as HTMLImageElement | null
    expect(ssrImg).not.toBeNull()
    expect(ssrImg?.className).toContain('opacity-0')
    expect(container.querySelector('svg')).not.toBeNull()

    // Simulate HTTP 403 / broken image completing BEFORE React attaches onError
    setImageMetrics(ssrImg as HTMLImageElement, {
      complete: true,
      naturalWidth: 0,
      naturalHeight: 0,
      currentSrc: brokenUrl,
    })

    act(() => {
      root = hydrateRoot(container, element)
    })

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.textContent).toBe('S')
  })

  it('promotes already-loaded SSR image immediately on hydration', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const logoUrl = 'https://cdn.example.com/loaded.png'
    const element = <StationAvatar stationId="st-ok" stationName="Loaded FM" logoUrl={logoUrl} />

    container.innerHTML = renderToString(element)
    const ssrImg = container.querySelector('img') as HTMLImageElement

    setImageMetrics(ssrImg, {
      complete: true,
      naturalWidth: 200,
      naturalHeight: 200,
      currentSrc: logoUrl,
    })

    act(() => {
      root = hydrateRoot(container, element)
    })

    expect(consoleErrorSpy).not.toHaveBeenCalled()
    const hydratedImg = container.querySelector('img')
    expect(hydratedImg).not.toBeNull()
    expect(hydratedImg?.className).toContain('opacity-100')
    expect(container.querySelector('svg')).toBeNull()
  })

  it('does not prematurely drop a deferred lazy card image with empty currentSrc', () => {
    const logoUrl = 'https://cdn.example.com/below-the-fold.png'
    const element = <StationAvatar stationId="st-lazy" stationName="Lazy FM" logoUrl={logoUrl} />

    container.innerHTML = renderToString(element)
    const ssrImg = container.querySelector('img') as HTMLImageElement

    // Simulate WebKit deferred lazy quirk: complete=true, naturalWidth=0, currentSrc=''
    setImageMetrics(ssrImg, {
      complete: true,
      naturalWidth: 0,
      naturalHeight: 0,
      currentSrc: '',
    })

    act(() => {
      root = hydrateRoot(container, element)
    })

    // Still showing generated fallback, but <img> remains mounted so lazy load can finish
    const hydratedImg = container.querySelector('img') as HTMLImageElement | null
    expect(hydratedImg).not.toBeNull()
    expect(hydratedImg?.className).toContain('opacity-0')
    expect(container.querySelector('svg')).not.toBeNull()

    // Once scrolled into view and loaded, real logo fades in
    setImageMetrics(hydratedImg as HTMLImageElement, {
      complete: true,
      naturalWidth: 120,
      naturalHeight: 120,
      currentSrc: logoUrl,
    })

    act(() => {
      hydratedImg?.dispatchEvent(new Event('load'))
    })

    expect(container.querySelector('img')?.className).toContain('opacity-100')
    expect(container.querySelector('svg')).toBeNull()
  })

  it('resets load state when logoUrl changes and keeps state when two stations share the same URL', () => {
    root = createRoot(container)
    act(() => {
      root?.render(
        <StationAvatar
          stationId="st-a"
          stationName="Alpha Radio"
          logoUrl="https://cdn.example.com/a.png"
          variant="compact"
        />,
      )
    })

    const firstImg = container.querySelector('img') as HTMLImageElement
    setImageMetrics(firstImg, { complete: true, naturalWidth: 64, naturalHeight: 64 })
    act(() => {
      firstImg.dispatchEvent(new Event('load'))
    })
    expect(container.querySelector('img')?.className).toContain('opacity-100')
    expect(container.querySelector('svg')).toBeNull()

    // Same URL on another station stays loaded without flicker
    act(() => {
      root?.render(
        <StationAvatar
          stationId="st-a2"
          stationName="Alpha Two"
          logoUrl="https://cdn.example.com/a.png"
          variant="compact"
        />,
      )
    })
    expect(container.querySelector('img')?.className).toContain('opacity-100')
    expect(container.querySelector('svg')).toBeNull()

    // Switching to a new URL resets back to loading (generated avatar shown until loaded)
    act(() => {
      root?.render(
        <StationAvatar
          stationId="st-b"
          stationName="Beta Radio"
          logoUrl="https://cdn.example.com/b.png"
          variant="compact"
        />,
      )
    })
    expect(container.querySelector('img')?.className).toContain('opacity-0')
    expect(container.querySelector('svg')).not.toBeNull()
    expect(container.textContent).toBe('B')
  })

  it('extracts initials safely for leading whitespace, empty names, and surrogate-pair Unicode', () => {
    root = createRoot(container)

    act(() => {
      root?.render(<StationAvatar stationId="st-1" stationName="   nova fm" logoUrl={null} />)
    })
    expect(container.textContent).toBe('N')

    act(() => {
      root?.render(<StationAvatar stationId="st-2" stationName="   " logoUrl={null} />)
    })
    expect(container.textContent).toBe('?')

    act(() => {
      root?.render(<StationAvatar stationId="st-3" stationName="📻 Radio" logoUrl={null} />)
    })
    expect(container.textContent).toBe('📻')
  })

  it('supports profile and compact variants consistently on error and load', () => {
    root = createRoot(container)

    for (const variant of ['compact', 'profile'] as const) {
      act(() => {
        root?.render(
          <StationAvatar
            stationId={`st-${variant}`}
            stationName="Pulse FM"
            logoUrl={`https://cdn.example.com/${variant}.png`}
            variant={variant}
          />,
        )
      })

      const img = container.querySelector('img') as HTMLImageElement | null
      expect(img).not.toBeNull()
      expect(img?.getAttribute('loading')).toBeNull()
      expect(container.querySelector('svg')).not.toBeNull()

      act(() => {
        img?.dispatchEvent(new Event('error'))
      })

      expect(container.querySelector('img')).toBeNull()
      expect(container.querySelector('svg')).not.toBeNull()
      expect(container.textContent).toBe('P')
    }
  })
})
