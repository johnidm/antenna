import { useEffect, useRef, useState } from 'react'
import type { NowPlaying, NowPlayingResponse, StreamInfo } from '@/domain/now-playing'

const DEFAULT_POLL_INTERVAL_MS = 20_000
const MAX_TRACK_HISTORY = 6

export type NowPlayingHistoryEntry = {
  track: NowPlaying
  detectedAt: number
}

export type UseNowPlayingResult = {
  nowPlaying: NowPlaying | null
  streamInfo: StreamInfo | null
  trackHistory: NowPlayingHistoryEntry[]
}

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
}: UseNowPlayingOptions): UseNowPlayingResult {
  const [nowPlaying, setNowPlaying] = useState<NowPlaying | null>(null)
  const [streamInfo, setStreamInfo] = useState<StreamInfo | null>(null)
  const [trackHistory, setTrackHistory] = useState<NowPlayingHistoryEntry[]>([])
  const unsupportedStationIdRef = useRef<string | null>(null)

  useEffect(() => {
    setNowPlaying(null)
    setStreamInfo(null)
    setTrackHistory([])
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

        if (!json.data.supported && json.data.transient) {
          // Transient probe failure (network error, timeout) — keep polling and
          // leave the last known metadata and stream info in place instead of giving up permanently.
          return
        }

        if (json.data.streamInfo !== undefined) {
          setStreamInfo(json.data.streamInfo)
        }

        if (!json.data.supported) {
          unsupportedStationIdRef.current = stationId
          stopPolling()
          setNowPlaying(null)
          return
        }

        const nextTrack = json.data.nowPlaying
        setNowPlaying(nextTrack)
        if (nextTrack) {
          setTrackHistory((prev) => {
            const normalizedNext = nextTrack.raw.toLowerCase()
            if (prev[0]?.track.raw.toLowerCase() === normalizedNext) {
              return prev
            }
            const deduped = prev.filter((item) => item.track.raw.toLowerCase() !== normalizedNext)
            return [{ track: nextTrack, detectedAt: Date.now() }, ...deduped].slice(
              0,
              MAX_TRACK_HISTORY,
            )
          })
        }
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

  return { nowPlaying, streamInfo, trackHistory }
}
