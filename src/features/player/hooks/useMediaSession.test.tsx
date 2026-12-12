// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'
import { useMediaSession } from '@/features/player/hooks/useMediaSession'

class MockMediaMetadata {
  title: string
  artist: string
  album: string
  artwork: MediaImage[]

  constructor(init: MediaMetadataInit = {}) {
    this.title = init.title ?? ''
    this.artist = init.artist ?? ''
    this.album = init.album ?? ''
    this.artwork = init.artwork ?? []
  }
}

type MockMediaSession = {
  metadata: MockMediaMetadata | null
  playbackState: MediaSessionPlaybackState
  handlers: Map<MediaSessionAction, MediaSessionActionHandler | null>
  setActionHandler: ReturnType<typeof vi.fn>
}

function createMockMediaSession(): MockMediaSession {
  const handlers = new Map<MediaSessionAction, MediaSessionActionHandler | null>()
  return {
    metadata: null,
    playbackState: 'none',
    handlers,
    setActionHandler: vi.fn(
      (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
        handlers.set(action, handler)
      },
    ),
  }
}

const sampleStation: Station = {
  id: 'st-1',
  name: 'Nova FM',
  slug: 'nova-fm',
  country: 'Brazil',
  countryCode: 'BR',
  language: 'portuguese',
  streamUrl: 'https://stream.example.com/nova',
  homepageUrl: 'https://nova.example.com',
  logoUrl: 'https://nova.example.com/logo.png',
  tags: ['jazz'],
}

type HarnessProps = Parameters<typeof useMediaSession>[0]

function Harness(props: HarnessProps) {
  useMediaSession(props)
  return null
}

describe('useMediaSession', () => {
  let container: HTMLDivElement
  let root: Root
  let mockSession: MockMediaSession
  const originalMediaMetadata = globalThis.MediaMetadata
  const originalMediaSessionDescriptor = Object.getOwnPropertyDescriptor(
    window.navigator,
    'mediaSession',
  )

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    mockSession = createMockMediaSession()
    Object.defineProperty(window.navigator, 'mediaSession', {
      configurable: true,
      value: mockSession,
    })
    ;(globalThis as { MediaMetadata?: unknown }).MediaMetadata = MockMediaMetadata

    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    if (originalMediaSessionDescriptor) {
      Object.defineProperty(window.navigator, 'mediaSession', originalMediaSessionDescriptor)
    } else {
      Reflect.deleteProperty(window.navigator, 'mediaSession')
    }
    ;(globalThis as { MediaMetadata?: unknown }).MediaMetadata = originalMediaMetadata
    vi.restoreAllMocks()
  })

  it('sets MediaMetadata with Antenna album, artwork fallback, and playbackState', () => {
    const callbacks = {
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onPrev: vi.fn(),
      onNext: vi.fn(),
    }

    act(() => {
      root.render(
        <Harness
          station={sampleStation}
          isPlaying={true}
          canPrev={true}
          canNext={true}
          {...callbacks}
        />,
      )
    })

    expect(mockSession.metadata).toBeInstanceOf(MockMediaMetadata)
    expect(mockSession.metadata?.title).toBe('Nova FM')
    expect(mockSession.metadata?.artist).toBe('Brazil')
    expect(mockSession.metadata?.album).toBe('Antenna')
    expect(mockSession.metadata?.artwork).toEqual([
      { src: 'https://nova.example.com/logo.png' },
      { src: '/logo/web-app-manifest-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/logo/web-app-manifest-512x512.png', sizes: '512x512', type: 'image/png' },
    ])
    expect(mockSession.playbackState).toBe('playing')

    act(() => {
      root.render(
        <Harness
          station={sampleStation}
          isPlaying={false}
          canPrev={true}
          canNext={true}
          {...callbacks}
        />,
      )
    })

    expect(mockSession.playbackState).toBe('paused')
  })

  it('excludes SVG and unsafe logo URLs and falls back to Live Radio when country is null', () => {
    const callbacks = {
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onPrev: vi.fn(),
      onNext: vi.fn(),
    }

    const svgStation: Station = {
      ...sampleStation,
      country: null,
      logoUrl: 'https://nova.example.com/logo.svg',
    }

    act(() => {
      root.render(
        <Harness
          station={svgStation}
          isPlaying={false}
          canPrev={false}
          canNext={false}
          {...callbacks}
        />,
      )
    })

    expect(mockSession.metadata?.artist).toBe('Live Radio')
    expect(mockSession.metadata?.artwork).toEqual([
      { src: '/logo/web-app-manifest-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/logo/web-app-manifest-512x512.png', sizes: '512x512', type: 'image/png' },
    ])

    const unsafeStation: Station = {
      ...sampleStation,
      logoUrl: 'javascript:alert(1)',
    }

    act(() => {
      root.render(
        <Harness
          station={unsafeStation}
          isPlaying={false}
          canPrev={false}
          canNext={false}
          {...callbacks}
        />,
      )
    })

    expect(mockSession.metadata?.artwork).toEqual([
      { src: '/logo/web-app-manifest-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/logo/web-app-manifest-512x512.png', sizes: '512x512', type: 'image/png' },
    ])
  })

  it('wires play/pause/stop/prev/next handlers, clears seek handlers, and disables unavailable nav actions', () => {
    const callbacks = {
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onPrev: vi.fn(),
      onNext: vi.fn(),
    }

    act(() => {
      root.render(
        <Harness
          station={sampleStation}
          isPlaying={true}
          canPrev={false}
          canNext={true}
          {...callbacks}
        />,
      )
    })

    mockSession.handlers.get('play')?.({ action: 'play' })
    mockSession.handlers.get('pause')?.({ action: 'pause' })
    mockSession.handlers.get('stop')?.({ action: 'stop' })
    mockSession.handlers.get('nexttrack')?.({ action: 'nexttrack' })

    expect(callbacks.onPlay).toHaveBeenCalledTimes(1)
    expect(callbacks.onPause).toHaveBeenCalledTimes(2)
    expect(callbacks.onNext).toHaveBeenCalledTimes(1)
    expect(mockSession.handlers.get('previoustrack')).toBeNull()
    expect(mockSession.handlers.get('seekbackward')).toBeNull()
    expect(mockSession.handlers.get('seekforward')).toBeNull()
    expect(mockSession.handlers.get('seekto')).toBeNull()

    act(() => {
      root.render(
        <Harness
          station={sampleStation}
          isPlaying={true}
          canPrev={true}
          canNext={false}
          {...callbacks}
        />,
      )
    })

    mockSession.handlers.get('previoustrack')?.({ action: 'previoustrack' })
    expect(callbacks.onPrev).toHaveBeenCalledTimes(1)
    expect(mockSession.handlers.get('nexttrack')).toBeNull()
  })

  it('clears metadata, playbackState, and action handlers when station is null or unmounted', () => {
    const callbacks = {
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onPrev: vi.fn(),
      onNext: vi.fn(),
    }

    act(() => {
      root.render(
        <Harness
          station={sampleStation}
          isPlaying={true}
          canPrev={true}
          canNext={true}
          {...callbacks}
        />,
      )
    })

    act(() => {
      root.render(
        <Harness station={null} isPlaying={false} canPrev={false} canNext={false} {...callbacks} />,
      )
    })

    expect(mockSession.metadata).toBeNull()
    expect(mockSession.playbackState).toBe('none')
    expect(mockSession.handlers.get('play')).toBeNull()
    expect(mockSession.handlers.get('pause')).toBeNull()
    expect(mockSession.handlers.get('nexttrack')).toBeNull()
  })

  it('no-ops safely when navigator.mediaSession is unavailable', () => {
    Reflect.deleteProperty(window.navigator, 'mediaSession')

    expect(() => {
      act(() => {
        root.render(
          <Harness
            station={sampleStation}
            isPlaying={true}
            canPrev={true}
            canNext={true}
            onPlay={vi.fn()}
            onPause={vi.fn()}
            onPrev={vi.fn()}
            onNext={vi.fn()}
          />,
        )
      })
    }).not.toThrow()
  })

  it('uses nowPlaying track title, artist, and station album when available and falls back when cleared', () => {
    const callbacks = {
      onPlay: vi.fn(),
      onPause: vi.fn(),
      onPrev: vi.fn(),
      onNext: vi.fn(),
    }

    act(() => {
      root.render(
        <Harness
          station={sampleStation}
          nowPlaying={{
            raw: 'Miles Davis - So What',
            artist: 'Miles Davis',
            title: 'So What',
          }}
          isPlaying={true}
          canPrev={true}
          canNext={true}
          {...callbacks}
        />,
      )
    })

    expect(mockSession.metadata?.title).toBe('So What')
    expect(mockSession.metadata?.artist).toBe('Miles Davis')
    expect(mockSession.metadata?.album).toBe('Nova FM')

    act(() => {
      root.render(
        <Harness
          station={sampleStation}
          nowPlaying={{
            raw: 'Morning Jazz Session',
            artist: null,
            title: 'Morning Jazz Session',
          }}
          isPlaying={true}
          canPrev={true}
          canNext={true}
          {...callbacks}
        />,
      )
    })

    expect(mockSession.metadata?.title).toBe('Morning Jazz Session')
    expect(mockSession.metadata?.artist).toBe('Nova FM')
    expect(mockSession.metadata?.album).toBe('Antenna')

    act(() => {
      root.render(
        <Harness
          station={sampleStation}
          nowPlaying={null}
          isPlaying={true}
          canPrev={true}
          canNext={true}
          {...callbacks}
        />,
      )
    })

    expect(mockSession.metadata?.title).toBe('Nova FM')
    expect(mockSession.metadata?.artist).toBe('Brazil')
    expect(mockSession.metadata?.album).toBe('Antenna')
  })
})
