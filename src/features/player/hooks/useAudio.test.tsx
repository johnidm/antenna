// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAudio } from '@/features/player/hooks/useAudio'

type HookState = ReturnType<typeof useAudio>

function AudioHarness({
  src,
  timeoutMs,
  onUpdate,
}: {
  src: string | null
  timeoutMs?: number
  onUpdate: (value: HookState) => void
}) {
  const api = useAudio({ src, timeoutMs })
  onUpdate(api)
  return src ? (
    <audio
      key={api.audioKey}
      ref={api.audioRef}
      src={src}
      crossOrigin={api.crossOrigin}
      preload="none"
      {...api.audioProps}
    />
  ) : null
}

describe('useAudio', () => {
  let container: HTMLDivElement
  let root: Root
  let latest: HookState

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    vi.useFakeTimers()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('transitions idle -> buffering -> online -> idle and clears timeout on playing', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})

    act(() => {
      root.render(
        <AudioHarness
          src="https://stream.example.com/live"
          timeoutMs={5_000}
          onUpdate={(v) => {
            latest = v
          }}
        />,
      )
    })

    expect(latest.status).toBe('idle')

    act(() => {
      latest.play()
    })
    expect(latest.status).toBe('buffering')
    expect(latest.isBuffering).toBe(true)

    const audio = container.querySelector('audio') as HTMLAudioElement
    act(() => {
      audio.dispatchEvent(new Event('playing'))
    })
    expect(latest.status).toBe('online')
    expect(latest.isPlaying).toBe(true)

    // Advancing timers after playing must not trigger timeout
    act(() => {
      vi.advanceTimersByTime(10_000)
    })
    expect(latest.status).toBe('online')

    act(() => {
      latest.pause()
    })
    expect(latest.status).toBe('idle')
  })

  it('marks stream offline with timeout when buffering hangs beyond timeoutMs', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockReturnValue(new Promise(() => {}))
    const pauseSpy = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})

    act(() => {
      root.render(
        <AudioHarness
          src="https://stream.example.com/hanging"
          timeoutMs={5_000}
          onUpdate={(v) => {
            latest = v
          }}
        />,
      )
    })

    act(() => {
      latest.play()
    })
    expect(latest.status).toBe('buffering')

    act(() => {
      vi.advanceTimersByTime(5_000)
    })

    expect(latest.status).toBe('offline')
    expect(latest.failureReason).toBe('timeout')
    expect(latest.error).toBe('Connection timed out')
    expect(pauseSpy).toHaveBeenCalled()
  })

  it('reloads audio and marks buffering on manual retry() after offline', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const loadSpy = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})

    act(() => {
      root.render(
        <AudioHarness
          src="https://stream.example.com/drop"
          timeoutMs={5_000}
          onUpdate={(v) => {
            latest = v
          }}
        />,
      )
    })

    const audio = container.querySelector('audio') as HTMLAudioElement

    // Never-played source that errors goes straight offline (no automatic reconnect).
    act(() => {
      latest.play()
      audio.dispatchEvent(new Event('error'))
    })
    expect(latest.status).toBe('offline')

    act(() => {
      latest.retry()
    })
    expect(loadSpy).toHaveBeenCalledTimes(1)
    expect(playSpy).toHaveBeenCalledTimes(2)
    expect(latest.status).toBe('buffering')
  })

  it('auto-reconnects a dropped live stream and recovers when it plays again', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const loadSpy = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})

    act(() => {
      root.render(
        <AudioHarness
          src="https://stream.example.com/live"
          timeoutMs={5_000}
          onUpdate={(v) => {
            latest = v
          }}
        />,
      )
    })

    const audio = container.querySelector('audio') as HTMLAudioElement

    act(() => {
      latest.play()
      audio.dispatchEvent(new Event('playing'))
    })
    expect(latest.status).toBe('online')

    // A live stream that "ends" dropped its connection: reconnect rather than give up.
    act(() => {
      audio.dispatchEvent(new Event('ended'))
    })
    expect(latest.status).toBe('reconnecting')
    expect(latest.isReconnecting).toBe(true)
    expect(latest.reconnectAttempt).toBe(1)

    // Backoff elapses, the reconnect attempt reloads and replays the element.
    act(() => {
      vi.advanceTimersByTime(1_000)
    })
    expect(loadSpy).toHaveBeenCalledTimes(1)
    expect(playSpy).toHaveBeenCalledTimes(2)
    expect(latest.status).toBe('reconnecting')

    act(() => {
      audio.dispatchEvent(new Event('playing'))
    })
    expect(latest.status).toBe('online')
    expect(latest.reconnectAttempt).toBe(0)
  })

  it('gives up with offline after exhausting reconnect attempts', () => {
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})

    act(() => {
      root.render(
        <AudioHarness
          src="https://stream.example.com/flaky"
          timeoutMs={5_000}
          onUpdate={(v) => {
            latest = v
          }}
        />,
      )
    })

    const audio = container.querySelector('audio') as HTMLAudioElement

    act(() => {
      latest.play()
      audio.dispatchEvent(new Event('playing'))
      audio.dispatchEvent(new Event('ended'))
    })
    expect(latest.status).toBe('reconnecting')

    // Every reconnect attempt stalls (never fires 'playing'); walk through the whole budget.
    act(() => {
      vi.advanceTimersByTime(120_000)
    })
    expect(latest.status).toBe('offline')
    expect(latest.failureReason).toBe('timeout')
  })

  it('holds for the network while offline and resumes when it returns', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})

    const setOnline = (value: boolean) => {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value })
    }

    try {
      act(() => {
        root.render(
          <AudioHarness
            src="https://stream.example.com/mobile"
            timeoutMs={5_000}
            onUpdate={(v) => {
              latest = v
            }}
          />,
        )
      })

      const audio = container.querySelector('audio') as HTMLAudioElement

      act(() => {
        latest.play()
        audio.dispatchEvent(new Event('playing'))
      })
      expect(latest.status).toBe('online')
      expect(playSpy).toHaveBeenCalledTimes(1)

      // Network drops: hold without consuming the retry budget.
      act(() => {
        setOnline(false)
        window.dispatchEvent(new Event('offline'))
      })
      expect(latest.status).toBe('reconnecting')
      expect(latest.isWaitingForNetwork).toBe(true)

      // Timers passing must not fire a reconnect attempt while the network is down.
      act(() => {
        vi.advanceTimersByTime(60_000)
      })
      expect(playSpy).toHaveBeenCalledTimes(1)

      // Network returns: reconnect immediately.
      act(() => {
        setOnline(true)
        window.dispatchEvent(new Event('online'))
      })
      expect(latest.isWaitingForNetwork).toBe(false)
      expect(playSpy).toHaveBeenCalledTimes(2)

      act(() => {
        audio.dispatchEvent(new Event('playing'))
      })
      expect(latest.status).toBe('online')
    } finally {
      setOnline(true)
    }
  })

  it('returns to idle without marking offline on NotAllowedError (autoplay block)', async () => {
    const notAllowed = new Error('Autoplay prevented')
    notAllowed.name = 'NotAllowedError'
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockRejectedValue(notAllowed)

    act(() => {
      root.render(
        <AudioHarness
          src="https://stream.example.com/autoplay"
          timeoutMs={5_000}
          onUpdate={(v) => {
            latest = v
          }}
        />,
      )
    })

    await act(async () => {
      latest.play()
      await Promise.resolve()
    })

    expect(latest.status).toBe('idle')
    expect(latest.failureReason).toBeNull()
    expect(latest.error).toBeNull()
  })

  it('tries CORS mode when Web Audio exists and falls back cleanly to plain <audio> on CORS error', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    const originalAudioContext = globalThis.AudioContext
    Object.defineProperty(globalThis, 'AudioContext', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })

    try {
      act(() => {
        root.render(
          <AudioHarness
            src="https://nocors.example.com/stream"
            timeoutMs={5_000}
            onUpdate={(v) => {
              latest = v
            }}
          />,
        )
      })

      expect(latest.audioKey).toBe('cors')
      expect(latest.crossOrigin).toBe('anonymous')

      const corsAudio = container.querySelector('audio') as HTMLAudioElement
      act(() => {
        latest.play()
      })
      expect(playSpy).toHaveBeenCalledTimes(1)

      // Pre-play CORS rejection remounts plain <audio> without surfacing offline status
      act(() => {
        corsAudio.dispatchEvent(new Event('error'))
      })

      expect(latest.audioKey).toBe('plain')
      expect(latest.crossOrigin).toBeUndefined()
      expect(latest.status).toBe('buffering')
      expect(playSpy).toHaveBeenCalledTimes(2)

      const plainAudio = container.querySelector('audio') as HTMLAudioElement
      expect(plainAudio).not.toBe(corsAudio)

      act(() => {
        plainAudio.dispatchEvent(new Event('playing'))
      })
      expect(latest.status).toBe('online')
    } finally {
      Object.defineProperty(globalThis, 'AudioContext', {
        configurable: true,
        writable: true,
        value: originalAudioContext,
      })
    }
  })

  it('does not mark stream offline when CORS failure triggers both error event and play() rejection', async () => {
    let rejectFirstPlay: ((err: Error) => void) | undefined
    const playSpy = vi
      .spyOn(HTMLMediaElement.prototype, 'play')
      .mockImplementationOnce(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectFirstPlay = reject
          }),
      )
      .mockResolvedValueOnce(undefined)

    const originalAudioContext = globalThis.AudioContext
    Object.defineProperty(globalThis, 'AudioContext', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    })

    try {
      act(() => {
        root.render(
          <AudioHarness
            src="https://nocors-dual.example.com/stream"
            timeoutMs={5_000}
            onUpdate={(v) => {
              latest = v
            }}
          />,
        )
      })

      const corsAudio = container.querySelector('audio') as HTMLAudioElement
      act(() => {
        latest.play()
      })
      expect(playSpy).toHaveBeenCalledTimes(1)

      // Browser fires 'error' on the CORS element, triggering remount to plain <audio>
      act(() => {
        corsAudio.dispatchEvent(new Event('error'))
      })
      expect(latest.audioKey).toBe('plain')
      expect(latest.status).toBe('buffering')
      expect(playSpy).toHaveBeenCalledTimes(2)

      // Stale play() promise from the unmounted CORS <audio> rejects with NotSupportedError
      await act(async () => {
        const notSupported = new Error('The element has no supported sources.')
        notSupported.name = 'NotSupportedError'
        rejectFirstPlay?.(notSupported)
        await Promise.resolve()
      })

      // Plain fallback must stay buffering (not flipped to offline) and play cleanly
      expect(latest.status).toBe('buffering')
      expect(latest.failureReason).toBeNull()

      const plainAudio = container.querySelector('audio') as HTMLAudioElement
      act(() => {
        plainAudio.dispatchEvent(new Event('playing'))
      })
      expect(latest.status).toBe('online')
    } finally {
      Object.defineProperty(globalThis, 'AudioContext', {
        configurable: true,
        writable: true,
        value: originalAudioContext,
      })
    }
  })
})
