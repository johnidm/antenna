import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getStreamFailureMessage,
  isMixedContentStream,
  type StreamFailureReason,
  type StreamStatus,
} from '@/features/player/stream-status-store'

const STREAM_TIMEOUT_MS = 12_000
/** A stream that has already played, then stalls: recover fast instead of waiting the full connect budget. */
const STALL_RECONNECT_MS = 6_000
/** Backoff for automatic reconnection after a dropped/stalled live stream. */
const RECONNECT_BASE_DELAY_MS = 1_000
const RECONNECT_MAX_DELAY_MS = 30_000
const MAX_RECONNECT_ATTEMPTS = 5

const MEDIA_ERR_SRC_NOT_SUPPORTED = 4

type AudioKey = 'cors' | 'plain'

type NetworkInformation = { effectiveType?: string; saveData?: boolean }

function hasWebAudioSupport(): boolean {
  if (typeof window === 'undefined') return false
  const win = globalThis as typeof globalThis & {
    AudioContext?: typeof AudioContext
    webkitAudioContext?: typeof AudioContext
  }
  return typeof win.AudioContext === 'function' || typeof win.webkitAudioContext === 'function'
}

function getConnectionInfo(): NetworkInformation | null {
  if (typeof navigator === 'undefined') return null
  const nav = navigator as Navigator & {
    connection?: NetworkInformation
    mozConnection?: NetworkInformation
    webkitConnection?: NetworkInformation
  }
  return nav.connection ?? nav.mozConnection ?? nav.webkitConnection ?? null
}

/** Widen the connect/stall budget on slow links so a working-but-slow stream is not killed early. */
function adaptiveTimeout(base: number): number {
  const info = getConnectionInfo()
  if (!info) return base
  switch (info.effectiveType) {
    case 'slow-2g':
      return Math.round(base * 2.5)
    case '2g':
      return base * 2
    case '3g':
      return Math.round(base * 1.5)
    default:
      return info.saveData ? Math.round(base * 1.5) : base
  }
}

function reconnectDelay(attempt: number): number {
  return Math.min(RECONNECT_MAX_DELAY_MS, RECONNECT_BASE_DELAY_MS * 2 ** (attempt - 1))
}

/** False only when the browser is certain it is offline. */
function isNetworkOnline(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false
}

type UseAudioOptions = {
  src: string | null
  timeoutMs?: number
}

type UseAudioReturn = {
  audioRef: React.RefObject<HTMLAudioElement | null>
  audioKey: AudioKey
  crossOrigin: 'anonymous' | undefined
  useCorsAudio: boolean
  status: StreamStatus
  failureReason: StreamFailureReason | null
  isPlaying: boolean
  isBuffering: boolean
  /** True while automatically reconnecting a dropped/stalled stream (includes the network-wait hold). */
  isReconnecting: boolean
  /** Which automatic reconnection attempt is in flight (1-based); 0 when not reconnecting. */
  reconnectAttempt: number
  maxReconnectAttempts: number
  /** True when reconnection is paused because the browser reports no network connection. */
  isWaitingForNetwork: boolean
  /** True when the browser refused to start playback without a user gesture (autoplay policy). */
  autoplayBlocked: boolean
  error: string | null
  play: () => void
  retry: () => void
  pause: () => void
  togglePlay: () => void
  audioProps: {
    onPlaying: () => void
    onPause: () => void
    onWaiting: () => void
    onStalled: () => void
    onCanPlay: () => void
    onEnded: () => void
    onError: () => void
  }
}

function classifyMediaError(el: HTMLAudioElement | null, src: string | null): StreamFailureReason {
  if (isMixedContentStream(src)) {
    return 'mixed_content'
  }

  if (el?.error?.code === MEDIA_ERR_SRC_NOT_SUPPORTED) {
    return 'unsupported'
  }

  return 'error'
}

export function useAudio({ src, timeoutMs = STREAM_TIMEOUT_MS }: UseAudioOptions): UseAudioReturn {
  const audioRef = useRef<HTMLAudioElement>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wantsPlayRef = useRef(false)
  const srcRef = useRef<string | null>(src)
  const hasPlayedCurrentSrcRef = useRef(false)
  const corsFallbackPendingRef = useRef(false)
  const reconnectingRef = useRef(false)
  const reconnectAttemptRef = useRef(0)
  const waitingForNetworkRef = useRef(false)

  const canUseCors = hasWebAudioSupport()
  const [noCorsSrcs, setNoCorsSrcs] = useState<ReadonlySet<string>>(() => new Set())
  const useCorsAudio = canUseCors && Boolean(src) && !noCorsSrcs.has(src as string)
  const useCorsAudioRef = useRef(useCorsAudio)
  useCorsAudioRef.current = useCorsAudio

  const [status, setStatus] = useState<StreamStatus>('idle')
  const [failureReason, setFailureReason] = useState<StreamFailureReason | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [autoplayBlocked, setAutoplayBlocked] = useState(false)
  const [reconnectAttempt, setReconnectAttempt] = useState(0)
  const [isWaitingForNetwork, setIsWaitingForNetwork] = useState(false)

  // A new source starts idle. Reset during render, not in an effect: otherwise the first commit
  // pairs the new station with the previous one's status, and can mark it offline untried.
  const [statusSrc, setStatusSrc] = useState(src)
  if (statusSrc !== src) {
    setStatusSrc(src)
    setAutoplayBlocked(false)
    setStatus('idle')
    setFailureReason(null)
    setError(null)
    setReconnectAttempt(0)
    setIsWaitingForNetwork(false)
  }

  const clearBufferingTimeout = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  const clearReconnectTimer = useCallback(() => {
    if (reconnectTimerRef.current !== null) {
      clearTimeout(reconnectTimerRef.current)
      reconnectTimerRef.current = null
    }
  }, [])

  const resetReconnectState = useCallback(() => {
    clearReconnectTimer()
    reconnectingRef.current = false
    reconnectAttemptRef.current = 0
    waitingForNetworkRef.current = false
    setReconnectAttempt(0)
    setIsWaitingForNetwork(false)
  }, [clearReconnectTimer])

  // Mutually recursive playback/reconnect handlers live in a ref so timers and DOM event
  // listeners always call the latest closures without re-subscribing or going stale.
  const handlersRef = useRef({
    handleConnectTimeout: () => {},
    runReconnectAttempt: () => {},
    beginReconnect: (_reason: StreamFailureReason) => {},
  })

  const armBufferingTimeout = useCallback(
    (ms: number) => {
      clearBufferingTimeout()
      timeoutRef.current = setTimeout(() => {
        timeoutRef.current = null
        handlersRef.current.handleConnectTimeout()
      }, ms)
    },
    [clearBufferingTimeout],
  )

  const triggerCorsFallback = useCallback((failedSrc: string | null): boolean => {
    if (
      !failedSrc ||
      !useCorsAudioRef.current ||
      hasPlayedCurrentSrcRef.current ||
      corsFallbackPendingRef.current
    ) {
      return false
    }
    corsFallbackPendingRef.current = true
    useCorsAudioRef.current = false
    setNoCorsSrcs((prev) => {
      if (prev.has(failedSrc)) return prev
      const next = new Set(prev)
      next.add(failedSrc)
      return next
    })
    setStatus('buffering')
    setFailureReason(null)
    setError(null)
    return true
  }, [])

  const failOffline = useCallback(
    (reason: StreamFailureReason) => {
      clearBufferingTimeout()
      resetReconnectState()
      wantsPlayRef.current = false
      audioRef.current?.pause()
      setStatus('offline')
      setFailureReason(reason)
      setError(getStreamFailureMessage(reason))
    },
    [clearBufferingTimeout, resetReconnectState],
  )

  const startPlayback = useCallback(
    (shouldReload: boolean) => {
      const el = audioRef.current
      const targetSrc = srcRef.current
      if (!el || !targetSrc) return

      // A fresh (re)start is user-driven: drop any in-flight automatic reconnection.
      resetReconnectState()

      // Browsers force HTTP audio on an HTTPS page to HTTPS, which hangs until the buffering
      // timeout for HTTP-only servers. The catalog stores HTTPS wherever it works, so fail fast.
      if (isMixedContentStream(targetSrc)) {
        clearBufferingTimeout()
        wantsPlayRef.current = false
        setStatus('offline')
        setFailureReason('mixed_content')
        setError(getStreamFailureMessage('mixed_content'))
        return
      }

      wantsPlayRef.current = true
      setAutoplayBlocked(false)
      setStatus('buffering')
      setFailureReason(null)
      setError(null)
      armBufferingTimeout(adaptiveTimeout(timeoutMs))

      if (shouldReload && typeof el.load === 'function') {
        el.load()
      }

      Promise.resolve(el.play()).catch((e: unknown) => {
        if (audioRef.current !== el || srcRef.current !== targetSrc || !wantsPlayRef.current) {
          return
        }
        if (corsFallbackPendingRef.current) return
        if (e instanceof Error && e.name === 'AbortError') return

        if (e instanceof Error && e.name === 'NotAllowedError') {
          clearBufferingTimeout()
          wantsPlayRef.current = false
          setAutoplayBlocked(true)
          setStatus('idle')
          setFailureReason(null)
          setError(null)
          return
        }

        // If CORS mode failed before playback started, transparently fall back to a plain <audio>.
        if (triggerCorsFallback(targetSrc)) {
          return
        }

        clearBufferingTimeout()
        wantsPlayRef.current = false
        const reason = classifyMediaError(el, targetSrc)
        setStatus('offline')
        setFailureReason(reason)
        setError(e instanceof Error && e.message ? e.message : getStreamFailureMessage(reason))
      })
    },
    [
      armBufferingTimeout,
      clearBufferingTimeout,
      resetReconnectState,
      timeoutMs,
      triggerCorsFallback,
    ],
  )

  // Assign the latest reconnect closures every render. Pure ref writes (never read during render),
  // so timers/listeners captured earlier still invoke current state via handlersRef.current.
  handlersRef.current.runReconnectAttempt = () => {
    const el = audioRef.current
    const targetSrc = srcRef.current
    if (!el || !targetSrc || !wantsPlayRef.current) return
    if (!isNetworkOnline()) {
      // Hold until the network returns; the 'online' listener resumes.
      reconnectingRef.current = true
      waitingForNetworkRef.current = true
      setIsWaitingForNetwork(true)
      setStatus('reconnecting')
      setFailureReason(null)
      setError(null)
      return
    }
    reconnectingRef.current = true
    waitingForNetworkRef.current = false
    setIsWaitingForNetwork(false)
    setStatus('reconnecting')
    setFailureReason(null)
    setError(null)
    armBufferingTimeout(adaptiveTimeout(timeoutMs))
    if (typeof el.load === 'function') {
      el.load()
    }
    Promise.resolve(el.play()).catch((e: unknown) => {
      if (audioRef.current !== el || srcRef.current !== targetSrc || !wantsPlayRef.current) return
      if (e instanceof Error && e.name === 'AbortError') return
      handlersRef.current.beginReconnect('error')
    })
  }

  handlersRef.current.beginReconnect = (reason: StreamFailureReason) => {
    clearBufferingTimeout()
    clearReconnectTimer()
    if (!wantsPlayRef.current || !srcRef.current) return

    if (!isNetworkOnline()) {
      reconnectingRef.current = true
      waitingForNetworkRef.current = true
      setIsWaitingForNetwork(true)
      setStatus('reconnecting')
      setFailureReason(null)
      setError(null)
      return
    }

    if (reconnectAttemptRef.current >= MAX_RECONNECT_ATTEMPTS) {
      failOffline(reason)
      return
    }

    reconnectingRef.current = true
    reconnectAttemptRef.current += 1
    waitingForNetworkRef.current = false
    setReconnectAttempt(reconnectAttemptRef.current)
    setIsWaitingForNetwork(false)
    setStatus('reconnecting')
    setFailureReason(null)
    setError(null)

    reconnectTimerRef.current = setTimeout(() => {
      reconnectTimerRef.current = null
      handlersRef.current.runReconnectAttempt()
    }, reconnectDelay(reconnectAttemptRef.current))
  }

  handlersRef.current.handleConnectTimeout = () => {
    // Buffer drained or a connect attempt stalled. Reconnect when the stream had been playing
    // (or is already mid-reconnect); otherwise an initial connect simply never arrived.
    if (wantsPlayRef.current && (hasPlayedCurrentSrcRef.current || reconnectingRef.current)) {
      handlersRef.current.beginReconnect('timeout')
      return
    }
    resetReconnectState()
    wantsPlayRef.current = false
    audioRef.current?.pause()
    setStatus('offline')
    setFailureReason('timeout')
    setError(getStreamFailureMessage('timeout'))
  }

  const play = useCallback(() => {
    startPlayback(false)
  }, [startPlayback])

  const retry = useCallback(() => {
    startPlayback(true)
  }, [startPlayback])

  const pause = useCallback(() => {
    const el = audioRef.current
    wantsPlayRef.current = false
    corsFallbackPendingRef.current = false
    clearBufferingTimeout()
    resetReconnectState()
    if (el) {
      el.pause()
    }
    setAutoplayBlocked(false)
    setStatus('idle')
  }, [clearBufferingTimeout, resetReconnectState])

  const togglePlay = useCallback(() => {
    const el = audioRef.current
    if (!el) return
    if (status === 'offline') {
      retry()
      return
    }
    if (status === 'reconnecting') {
      pause()
      return
    }
    if (el.paused) {
      play()
    } else {
      pause()
    }
  }, [status, retry, play, pause])

  useEffect(() => {
    srcRef.current = src
    wantsPlayRef.current = false
    hasPlayedCurrentSrcRef.current = false
    corsFallbackPendingRef.current = false
    reconnectingRef.current = false
    reconnectAttemptRef.current = 0
    waitingForNetworkRef.current = false
    clearReconnectTimer()
    clearBufferingTimeout()

    if (!src) {
      audioRef.current?.pause()
    }
    return () => {
      clearBufferingTimeout()
      clearReconnectTimer()
    }
  }, [src, clearBufferingTimeout, clearReconnectTimer])

  // Pause automatic reconnection while the browser reports no network, and resume the moment it
  // returns — a dead zone should hold the session, not burn through the retry budget.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleOffline = () => {
      if (!wantsPlayRef.current) return
      clearBufferingTimeout()
      clearReconnectTimer()
      reconnectingRef.current = true
      waitingForNetworkRef.current = true
      setIsWaitingForNetwork(true)
      setStatus((prev) => (prev === 'offline' ? prev : 'reconnecting'))
      setFailureReason(null)
      setError(null)
    }
    const handleOnline = () => {
      if (!wantsPlayRef.current || !waitingForNetworkRef.current) return
      reconnectAttemptRef.current = 0
      waitingForNetworkRef.current = false
      setReconnectAttempt(0)
      setIsWaitingForNetwork(false)
      handlersRef.current.runReconnectAttempt()
    }
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [clearBufferingTimeout, clearReconnectTimer])

  // Immediately resume playback on the freshly mounted plain <audio> after a CORS fallback
  useEffect(() => {
    if (!useCorsAudio && corsFallbackPendingRef.current && srcRef.current) {
      corsFallbackPendingRef.current = false
      startPlayback(false)
    }
  }, [useCorsAudio, startPlayback])

  const audioProps = {
    onPlaying() {
      hasPlayedCurrentSrcRef.current = true
      clearBufferingTimeout()
      resetReconnectState()
      setStatus('online')
      setFailureReason(null)
      setError(null)
    },
    onPause() {
      if (corsFallbackPendingRef.current) return
      // el.load() during a reconnect, and the network-wait hold, can emit a spurious pause.
      if (reconnectingRef.current) return
      clearBufferingTimeout()
      wantsPlayRef.current = false
      setStatus((prev) => (prev === 'offline' ? prev : 'idle'))
    },
    onWaiting() {
      if (!wantsPlayRef.current) return
      if (reconnectingRef.current) {
        setStatus('reconnecting')
        armBufferingTimeout(adaptiveTimeout(timeoutMs))
        return
      }
      setStatus('buffering')
      armBufferingTimeout(
        hasPlayedCurrentSrcRef.current ? STALL_RECONNECT_MS : adaptiveTimeout(timeoutMs),
      )
    },
    onStalled() {
      if (!wantsPlayRef.current) return
      if (reconnectingRef.current) {
        setStatus('reconnecting')
        armBufferingTimeout(adaptiveTimeout(timeoutMs))
        return
      }
      setStatus('buffering')
      armBufferingTimeout(
        hasPlayedCurrentSrcRef.current ? STALL_RECONNECT_MS : adaptiveTimeout(timeoutMs),
      )
    },
    onCanPlay() {
      if (!wantsPlayRef.current) {
        setStatus((prev) => (prev === 'buffering' ? 'idle' : prev))
      }
    },
    onEnded() {
      // A live stream "ending" almost always means the connection dropped: try to reconnect.
      if (wantsPlayRef.current && (hasPlayedCurrentSrcRef.current || reconnectingRef.current)) {
        handlersRef.current.beginReconnect('ended')
        return
      }
      clearBufferingTimeout()
      resetReconnectState()
      wantsPlayRef.current = false
      setStatus('offline')
      setFailureReason('ended')
      setError(getStreamFailureMessage('ended'))
    },
    onError() {
      if (corsFallbackPendingRef.current) {
        return
      }
      if (wantsPlayRef.current && triggerCorsFallback(srcRef.current)) {
        return
      }
      const reason = classifyMediaError(audioRef.current, srcRef.current)
      // These never recover by retrying the same URL, so give up immediately.
      if (reason === 'mixed_content' || reason === 'unsupported') {
        failOffline(reason)
        return
      }
      if (wantsPlayRef.current && (hasPlayedCurrentSrcRef.current || reconnectingRef.current)) {
        handlersRef.current.beginReconnect(reason)
        return
      }
      failOffline(reason)
    },
  }

  return {
    audioRef,
    audioKey: useCorsAudio ? 'cors' : 'plain',
    crossOrigin: useCorsAudio ? 'anonymous' : undefined,
    useCorsAudio,
    status,
    failureReason,
    isPlaying: status === 'online',
    isBuffering: status === 'buffering',
    isReconnecting: status === 'reconnecting',
    reconnectAttempt,
    maxReconnectAttempts: MAX_RECONNECT_ATTEMPTS,
    isWaitingForNetwork,
    autoplayBlocked,
    error,
    play,
    retry,
    pause,
    togglePlay,
    audioProps,
  }
}
