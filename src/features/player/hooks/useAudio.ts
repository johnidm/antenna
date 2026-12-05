import { useCallback, useEffect, useRef, useState } from 'react'
import {
  getStreamFailureMessage,
  type StreamFailureReason,
  type StreamStatus,
} from '@/features/player/streamStatusStore'

const STREAM_TIMEOUT_MS = 12_000

const MEDIA_ERR_SRC_NOT_SUPPORTED = 4

type UseAudioOptions = {
  src: string | null
  timeoutMs?: number
}

type UseAudioReturn = {
  audioRef: React.RefObject<HTMLAudioElement | null>
  status: StreamStatus
  failureReason: StreamFailureReason | null
  isPlaying: boolean
  isBuffering: boolean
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
  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    src?.startsWith('http://')
  ) {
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

  const [status, setStatus] = useState<StreamStatus>('idle')
  const [failureReason, setFailureReason] = useState<StreamFailureReason | null>(null)
  const [error, setError] = useState<string | null>(null)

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

  const startPlayback = useCallback(
    (shouldReload: boolean) => {
      const el = audioRef.current
      const targetSrc = srcRef.current
      if (!el || !targetSrc) return

      wantsPlayRef.current = true
      setStatus('buffering')
      setFailureReason(null)
      setError(null)
      armBufferingTimeout()

      if (shouldReload && typeof el.load === 'function') {
        el.load()
      }

      Promise.resolve(el.play()).catch((e: unknown) => {
        if (srcRef.current !== targetSrc || !wantsPlayRef.current) return
        if (e instanceof Error && e.name === 'AbortError') return

        clearBufferingTimeout()
        wantsPlayRef.current = false

        if (e instanceof Error && e.name === 'NotAllowedError') {
          setStatus('idle')
          setFailureReason(null)
          setError(null)
          return
        }

        const reason = classifyMediaError(el, targetSrc)
        setStatus('offline')
        setFailureReason(reason)
        setError(e instanceof Error && e.message ? e.message : getStreamFailureMessage(reason))
      })
    },
    [armBufferingTimeout, clearBufferingTimeout],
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
    clearBufferingTimeout()
    if (el) {
      el.pause()
    }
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
    clearBufferingTimeout()
    setStatus('idle')
    setFailureReason(null)
    setError(null)
    if (!src) {
      audioRef.current?.pause()
    }
    return () => {
      clearBufferingTimeout()
    }
  }, [src, clearBufferingTimeout])

  const audioProps = {
    onPlaying() {
      clearBufferingTimeout()
      setStatus('online')
      setFailureReason(null)
      setError(null)
    },
    onPause() {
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
    status,
    failureReason,
    isPlaying: status === 'online',
    isBuffering: status === 'buffering',
    error,
    play,
    retry,
    pause,
    togglePlay,
    audioProps,
  }
}
