import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getStreamFailureMessage,
  isMixedContentStream,
  type StreamFailureReason,
  type StreamStatus,
} from '@/features/player/stream-status-store'

const STREAM_TIMEOUT_MS = 12_000

const MEDIA_ERR_SRC_NOT_SUPPORTED = 4

type AudioKey = 'cors' | 'plain'

function hasWebAudioSupport(): boolean {
  if (typeof window === 'undefined') return false
  const win = globalThis as typeof globalThis & {
    AudioContext?: typeof AudioContext
    webkitAudioContext?: typeof AudioContext
  }
  return typeof win.AudioContext === 'function' || typeof win.webkitAudioContext === 'function'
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
  const wantsPlayRef = useRef(false)
  const srcRef = useRef<string | null>(src)
  const hasPlayedCurrentSrcRef = useRef(false)
  const corsFallbackPendingRef = useRef(false)

  const canUseCors = hasWebAudioSupport()
  const [noCorsSrcs, setNoCorsSrcs] = useState<ReadonlySet<string>>(() => new Set())
  const useCorsAudio = canUseCors && Boolean(src) && !noCorsSrcs.has(src as string)
  const useCorsAudioRef = useRef(useCorsAudio)
  useCorsAudioRef.current = useCorsAudio

  const [status, setStatus] = useState<StreamStatus>('idle')
  const [failureReason, setFailureReason] = useState<StreamFailureReason | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [autoplayBlocked, setAutoplayBlocked] = useState(false)

  // A new source starts idle. Reset during render, not in an effect: otherwise the first commit
  // pairs the new station with the previous one's status, and can mark it offline untried.
  const [statusSrc, setStatusSrc] = useState(src)
  if (statusSrc !== src) {
    setStatusSrc(src)
    setAutoplayBlocked(false)
    setStatus('idle')
    setFailureReason(null)
    setError(null)
  }

  const clearBufferingTimeout = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current)
      timeoutRef.current = null
    }
  }, [])

  const armBufferingTimeout = useCallback(() => {
    clearBufferingTimeout()
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = null
      wantsPlayRef.current = false
      audioRef.current?.pause()
      setStatus('offline')
      setFailureReason('timeout')
      setError(getStreamFailureMessage('timeout'))
    }, timeoutMs)
  }, [clearBufferingTimeout, timeoutMs])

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

  const startPlayback = useCallback(
    (shouldReload: boolean) => {
      const el = audioRef.current
      const targetSrc = srcRef.current
      if (!el || !targetSrc) return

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
      armBufferingTimeout()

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
    [armBufferingTimeout, clearBufferingTimeout, triggerCorsFallback],
  )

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
    if (el) {
      el.pause()
    }
    setAutoplayBlocked(false)
    setStatus('idle')
  }, [clearBufferingTimeout])

  const togglePlay = useCallback(() => {
    const el = audioRef.current
    if (!el) return
    if (status === 'offline') {
      retry()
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
    clearBufferingTimeout()

    if (!src) {
      audioRef.current?.pause()
    }
    return () => {
      clearBufferingTimeout()
    }
  }, [src, clearBufferingTimeout])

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
      setStatus('online')
      setFailureReason(null)
      setError(null)
    },
    onPause() {
      if (corsFallbackPendingRef.current) return
      clearBufferingTimeout()
      wantsPlayRef.current = false
      setStatus((prev) => (prev === 'offline' ? prev : 'idle'))
    },
    onWaiting() {
      if (!wantsPlayRef.current) return
      setStatus('buffering')
      armBufferingTimeout()
    },
    onStalled() {
      if (!wantsPlayRef.current) return
      setStatus('buffering')
      armBufferingTimeout()
    },
    onCanPlay() {
      if (!wantsPlayRef.current) {
        setStatus((prev) => (prev === 'buffering' ? 'idle' : prev))
      }
    },
    onEnded() {
      clearBufferingTimeout()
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
      clearBufferingTimeout()
      wantsPlayRef.current = false
      const reason = classifyMediaError(audioRef.current, srcRef.current)
      setStatus('offline')
      setFailureReason(reason)
      setError(getStreamFailureMessage(reason))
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
    autoplayBlocked,
    error,
    play,
    retry,
    pause,
    togglePlay,
    audioProps,
  }
}
