import { useEffect, useRef, useState } from 'react'
import type { NowPlaying, NowPlayingResponse } from '@/domain/nowPlaying'

const DEFAULT_POLL_INTERVAL_MS = 20_000

type UseNowPlayingOptions = {
  stationId: string | null
  isPlaying: boolean
  pollIntervalMs?: number
}

function isDocumentHidden(): boolean {
  return typeof document !== 'undefined' && document.hidden
}

export function useNowPlaying({
  stationId,
  isPlaying,
  pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
}: UseNowPlayingOptions): NowPlaying | null {
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null)
  const unsupportedStationIdRef = useRef<string | null>(null)

  useEffect(() => {
    setNowPlaying(null)
    if (unsupportedStationIdRef.current !== stationId) {
      unsupportedStationIdRef.current = null
    }
  }, [stationId])

  useEffect(() => {
    if (!stationId || !isPlaying) return
    if (unsupportedStationIdRef.current === stationId) return

    let disposed = false
    let activeController: AbortController | null = null
    let intervalId: ReturnType<typeof setInterval> | null = null

    const stopPolling = () => {
      if (intervalId !== null) {
        clearInterval(intervalId)
        intervalId = null
      }
    }

    const pollOnce = async () => {
      if (disposed || isDocumentHidden()) return
      if (unsupportedStationIdRef.current === stationId) {
        stopPolling()
        return
      }

      activeController?.abort()
      const controller = new AbortController()
      activeController = controller

      try {
        const res = await fetch(
          `/api/radio/now-playing?stationId=${encodeURIComponent(stationId)}`,
          {
            method: 'GET',
            signal: controller.signal,
          },
        )
        if (!res.ok || disposed) return

        const json = (await res.json()) as { data?: NowPlayingResponse }
        if (disposed || !json?.data) return

        if (!json.data.supported) {
          if (json.data.transient) {
            // Transient probe failure (network error, timeout) — keep polling and
            // leave the last known metadata in place instead of giving up permanently.
            return
          }
          unsupportedStationIdRef.current = stationId
          stopPolling()
          setNowPlaying(null)
          return
        }

        setNowPlaying(json.data.nowPlaying)
      } catch {
        // Ignore aborts and transient network failures; keep audio playback unaffected.
      }
    }

    const startPolling = () => {
      if (intervalId !== null || unsupportedStationIdRef.current === stationId) return
      intervalId = setInterval(() => {
        void pollOnce()
      }, pollIntervalMs)
    }

    const handleVisibilityChange = () => {
      if (disposed) return
      if (isDocumentHidden()) {
        stopPolling()
      } else if (unsupportedStationIdRef.current !== stationId) {
        void pollOnce()
        startPolling()
      }
    }

    if (!isDocumentHidden()) {
      void pollOnce()
      startPolling()
    }

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange)
    }

    return () => {
      disposed = true
      stopPolling()
      activeController?.abort()
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange)
      }
    }
  }, [stationId, isPlaying, pollIntervalMs])

  return nowPlaying
}
