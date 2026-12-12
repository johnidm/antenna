import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react'
import type { NowPlaying, StreamInfo } from '@/domain/now-playing'
import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { Station } from '@/domain/station'
import { recordStationPlayed } from '@/features/history/store'
import { useAudio } from '@/features/player/hooks/useAudio'
import { useAudioAnalyser, type VisualizerMode } from '@/features/player/hooks/useAudioAnalyser'
import { useMediaSession } from '@/features/player/hooks/useMediaSession'
import { type NowPlayingHistoryEntry, useNowPlaying } from '@/features/player/hooks/useNowPlaying'
import { useStreamStatusSnapshot } from '@/features/player/hooks/useStreamStatus'
import {
  clearPlaybackSession,
  readPlaybackSession,
  writePlaybackSession,
} from '@/features/player/playback-session'
import {
  appendToTrail,
  findPreviousInTrail,
  readPlaybackTrail,
  writePlaybackTrail,
} from '@/features/player/playback-trail'
import { stationPlayback } from '@/features/player/station-playback'
import {
  isMixedContentStream,
  isStationMarkedOffline,
  type StreamFailureReason,
  type StreamStatus,
  setActiveStreamState,
} from '@/features/player/stream-status-store'
import {
  fetchRandomStation,
  fetchStationProfile,
  fetchStations,
} from '@/functions/stations.functions'

const MAX_CONTINUATION_PAGES = 3

const INTERACTIVE_CONTROL_SELECTOR =
  'button, [role="button"], [role="slider"], input, select, textarea, label, summary, [contenteditable="true"]'

function isInteractiveControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest(INTERACTIVE_CONTROL_SELECTOR) !== null
}

function findNextPlayableIndex(
  queue: Station[],
  fromIndex: number,
  offlineIds: ReadonlySet<string>,
): number {
  for (let i = fromIndex + 1; i < queue.length; i++) {
    if (!offlineIds.has(queue[i].id)) return i
  }
  return -1
}

export type PlayerQueueMeta = {
  query?: string
  country?: string
  countryCode?: string
  tag?: string
  hasMore: boolean
  lastCursorId?: string
}

type PlayerContextValue = {
  currentStation: Station | null
  nowPlaying: NowPlaying | null
  streamInfo: StreamInfo | null
  trackHistory: NowPlayingHistoryEntry[]
  visualizerMode: VisualizerMode
  readFrequencyData: (target: Uint8Array<ArrayBuffer>) => boolean
  readTimeDomainData: (target: Uint8Array<ArrayBuffer>) => boolean
  readAudioEnergy: () => number
  isDeckExpanded: boolean
  setDeckExpanded: (expanded: boolean) => void
  toggleDeckExpanded: () => void
  playRequestId: number
  status: StreamStatus
  failureReason: StreamFailureReason | null
  isPlaying: boolean
  isBuffering: boolean
  error: string | null
  volume: number
  isMuted: boolean
  setCurrentStation: (station: Station | null) => void
  playStation: (station: Station) => void
  playOrPause: (station: Station, beforePlay?: () => void) => void
  play: () => void
  retry: () => void
  pause: () => void
  togglePlay: () => void
  setVolume: (volume: number) => void
  toggleMute: () => void
  playRandom: (filters?: { country?: string; countryCode?: string; tag?: string }) => Promise<void>
  setQueue: (playableStations: Station[], meta: PlayerQueueMeta) => void
  playPrev: () => void
  playNext: () => Promise<void>
  closePlayer: () => void
  /** True once the user has dismissed the player; suppresses silent station preselection. */
  hasClosedPlayer: boolean
  loading: boolean
  randomLoading: boolean
  activeCountryFilter?: string
  activeTagFilter?: string
  atStart: boolean
  atEnd: boolean
}

const PlayerContext = createContext<PlayerContextValue | null>(null)

const EMPTY_META: PlayerQueueMeta = {
  hasMore: false,
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [currentStation, setCurrentStationState] = useState<Station | null>(null)
  const [playRequestId, setPlayRequestId] = useState(0)
  const [queue, setQueueState] = useState<Station[]>([])
  const [queueMeta, setQueueMeta] = useState<PlayerQueueMeta>(EMPTY_META)
  const [loading, setLoading] = useState(false)
  const [randomLoading, setRandomLoading] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [volume, setVolumeState] = useState(0.8)
  const [isDeckExpanded, setDeckExpanded] = useState(false)
  const [hasClosedPlayer, setHasClosedPlayer] = useState(false)
  const [hasRestoredSession, setHasRestoredSession] = useState(false)
  const [trail, setTrail] = useState<Station[]>([])
  const queueGenerationRef = useRef(0)
  const playbackIntentRef = useRef(0)
  const randomLoadingRef = useRef(false)
  const handledPlayRequestIdRef = useRef(0)
  const lastSrcRef = useRef<string | null>(null)
  /** True from a reload restore until the user explicitly plays or closes something. */
  const restoredSessionRef = useRef(false)
  const { offlineStationIds } = useStreamStatusSnapshot()

  const src = currentStation?.streamUrl ?? null

  const {
    audioRef,
    audioKey,
    crossOrigin,
    useCorsAudio,
    status,
    failureReason,
    isPlaying,
    isBuffering,
    autoplayBlocked,
    error,
    play: rawPlay,
    retry: rawRetry,
    pause,
    togglePlay: rawTogglePlay,
    audioProps,
  } = useAudio({ src })

  const { visualizerMode, resumeAnalyser, readFrequencyData, readTimeDomainData, readAudioEnergy } =
    useAudioAnalyser({
      audioRef,
      useCorsAudio,
      isPlaying,
      isMuted,
      volume,
    })

  const play = useCallback(() => {
    resumeAnalyser()
    rawPlay()
  }, [resumeAnalyser, rawPlay])

  const retry = useCallback(() => {
    resumeAnalyser()
    rawRetry()
  }, [resumeAnalyser, rawRetry])

  const togglePlay = useCallback(() => {
    resumeAnalyser()
    rawTogglePlay()
  }, [resumeAnalyser, rawTogglePlay])

  const toggleDeckExpanded = useCallback(() => {
    setDeckExpanded((prev) => !prev)
  }, [])

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev)
  }, [])

  const setVolume = useCallback((nextVolume: number) => {
    setVolumeState(nextVolume)
    if (nextVolume > 0) {
      setIsMuted(false)
    }
  }, [])

  const currentIndex = currentStation
    ? queue.findIndex((station) => station.id === currentStation.id)
    : -1

  const nextIndex = currentStation
    ? findNextPlayableIndex(queue, currentIndex, offlineStationIds)
    : -1

  const prevTrailIndex = currentStation
    ? findPreviousInTrail(trail, currentStation.id, (id) => offlineStationIds.has(id))
    : -1

  const atStart = prevTrailIndex === -1
  const atEnd = !currentStation || (nextIndex === -1 && !queueMeta.hasMore)

  const requestPlay = useCallback((station: Station) => {
    restoredSessionRef.current = false
    recordStationPlayed(station)
    setTrail((prev) => appendToTrail(prev, station))
    setPlayRequestId((prev) => prev + 1)
  }, [])

  const setCurrentStation = useCallback((station: Station | null) => {
    // A silent preselect must not replace the station restored from before a reload: route
    // components can hydrate after the provider's restore effect, with a stale empty player.
    if (station && restoredSessionRef.current) return
    setCurrentStationState(station)
  }, [])

  const playStation = useCallback(
    (station: Station) => {
      if (!station.streamUrl) return
      resumeAnalyser()
      const intent = ++playbackIntentRef.current
      setCurrentStationState(station)
      requestPlay(station)

      // Saved favorites/history may hold an HTTP URL the catalog has since moved to HTTPS.
      if (!isMixedContentStream(station.streamUrl)) return
      fetchStationProfile({ data: { key: station.id } })
        .then((res) => {
          if (intent !== playbackIntentRef.current || !res.ok) return
          const fresh = res.station
          if (!fresh?.streamUrl || isMixedContentStream(fresh.streamUrl)) return
          setCurrentStationState(fresh)
          requestPlay(fresh)
        })
        .catch((error: unknown) => {
          console.error('[PlayerProvider.playStation] Failed to refresh station:', error)
        })
    },
    [requestPlay, resumeAnalyser],
  )

  const playOrPause = useCallback(
    (station: Station, beforePlay?: () => void) => {
      if (
        currentStation?.id === station.id &&
        stationPlayback(station, status).action === 'pause'
      ) {
        pause()
        return
      }
      beforePlay?.()
      playStation(station)
    },
    [currentStation, status, pause, playStation],
  )

  const playRandom = useCallback(
    async (filters?: { country?: string; countryCode?: string; tag?: string }) => {
      if (randomLoadingRef.current) return
      resumeAnalyser()

      const country = filters !== undefined ? filters.country : queueMeta.country
      const countryCode = filters !== undefined ? filters.countryCode : queueMeta.countryCode
      const tag = filters !== undefined ? filters.tag : queueMeta.tag
      const excludeId = currentStation?.id

      const intent = ++playbackIntentRef.current
      randomLoadingRef.current = true
      setRandomLoading(true)

      try {
        const res = await fetchRandomStation({
          data: {
            ...(country ? { country } : {}),
            ...(countryCode ? { countryCode } : {}),
            ...(tag ? { tag } : {}),
            ...(excludeId ? { excludeId } : {}),
          },
        })

        if (intent !== playbackIntentRef.current) return

        if (!res.ok) {
          console.error('[PlayerProvider.playRandom] Failed to load random station:', res.error)
          return
        }

        if (res.station.streamUrl) {
          setCurrentStationState(res.station)
          requestPlay(res.station)
        }
      } catch (error) {
        if (intent !== playbackIntentRef.current) return
        console.error('[PlayerProvider.playRandom] Unexpected error loading random station:', error)
      } finally {
        randomLoadingRef.current = false
        setRandomLoading(false)
      }
    },
    [
      currentStation?.id,
      queueMeta.country,
      queueMeta.countryCode,
      queueMeta.tag,
      requestPlay,
      resumeAnalyser,
    ],
  )

  const setQueue = useCallback((playableStations: Station[], meta: PlayerQueueMeta) => {
    queueGenerationRef.current += 1
    setLoading(false)
    setQueueState(playableStations.filter((station) => Boolean(station.streamUrl)))
    setQueueMeta(meta)
  }, [])

  const playPrev = useCallback(() => {
    const previous = trail[prevTrailIndex]
    if (loading || !previous) return
    // Drop everything after the target so the next Previous keeps going further back.
    setTrail(trail.slice(0, prevTrailIndex + 1))
    playStation(previous)
  }, [loading, trail, prevTrailIndex, playStation])

  const playNext = useCallback(async () => {
    if (!currentStation || loading) return
    resumeAnalyser()

    const startFrom = currentIndex === -1 ? 0 : currentIndex + 1
    for (let i = startFrom; i < queue.length; i++) {
      const candidate = queue[i]
      if (candidate && !isStationMarkedOffline(candidate.id)) {
        playbackIntentRef.current += 1
        setCurrentStationState(candidate)
        requestPlay(candidate)
        return
      }
    }

    if (!queueMeta.hasMore || !queueMeta.lastCursorId) return

    const generation = queueGenerationRef.current
    const intent = ++playbackIntentRef.current
    setLoading(true)
    try {
      let cursorId: string | undefined = queueMeta.lastCursorId
      let hasMore: boolean = queueMeta.hasMore
      const existingIds = new Set(queue.map((station) => station.id))
      const appendedPlayable: Station[] = []

      for (let attempt = 0; attempt < MAX_CONTINUATION_PAGES && hasMore && cursorId; attempt++) {
        const res = await fetchStations({
          data: {
            query: queueMeta.query,
            country: queueMeta.country,
            ...(queueMeta.countryCode ? { countryCode: queueMeta.countryCode } : {}),
            ...(queueMeta.tag ? { tag: queueMeta.tag } : {}),
            cursorId,
            pageSize: UI_PAGE_SIZE,
          },
        })

        // A newer pick or a replaced queue makes this page stale.
        if (generation !== queueGenerationRef.current || intent !== playbackIntentRef.current)
          return

        if (!res.ok) {
          console.error('[PlayerProvider.playNext] Failed to load next page:', res.error)
          return
        }

        const lastRaw = res.items[res.items.length - 1]
        cursorId = lastRaw?.id
        hasMore = res.hasMore && Boolean(cursorId)

        for (const item of res.items) {
          if (item.streamUrl && !existingIds.has(item.id) && !isStationMarkedOffline(item.id)) {
            existingIds.add(item.id)
            appendedPlayable.push(item)
          }
        }

        if (appendedPlayable.length > 0) break
      }

      setQueueMeta((prev) => ({
        ...prev,
        hasMore,
        lastCursorId: cursorId,
      }))

      if (appendedPlayable.length > 0) {
        setQueueState((prev) => [...prev, ...appendedPlayable])
        setCurrentStationState(appendedPlayable[0])
        requestPlay(appendedPlayable[0])
      }
    } catch (error) {
      if (generation !== queueGenerationRef.current) return
      console.error('[PlayerProvider.playNext] Unexpected error loading next page:', error)
    } finally {
      if (generation === queueGenerationRef.current) {
        setLoading(false)
      }
    }
  }, [currentIndex, currentStation, loading, queue, queueMeta, requestPlay, resumeAnalyser])

  const closePlayer = useCallback(() => {
    // Pause before clearing the station: that unmounts <audio>, and a detached element keeps playing.
    pause()
    // Invalidate in-flight random/next requests so they cannot reopen the player.
    playbackIntentRef.current += 1
    queueGenerationRef.current += 1
    setLoading(false)
    lastSrcRef.current = null
    restoredSessionRef.current = false
    setDeckExpanded(false)
    setHasClosedPlayer(true)
    setCurrentStationState(null)
  }, [pause])

  // Bring back the station from before a page reload, resuming it if it was playing.
  // Runs once after hydration so SSR markup is unaffected; it overrides any silent preselect.
  useEffect(() => {
    const session = readPlaybackSession()
    if (session) {
      restoredSessionRef.current = true
      playbackIntentRef.current += 1
      setCurrentStationState(session.station)
      if (session.playing) {
        setPlayRequestId((prev) => prev + 1)
      }
    }
    setTrail(readPlaybackTrail())
    setHasRestoredSession(true)
  }, [])

  useEffect(() => {
    if (hasRestoredSession) writePlaybackTrail(trail)
  }, [hasRestoredSession, trail])

  useEffect(() => {
    if (!hasRestoredSession) return
    if (!currentStation) {
      clearPlaybackSession()
      return
    }
    writePlaybackSession({
      station: currentStation,
      // A blocked autoplay still means "the user wants this playing": keep it for the next reload.
      playing: status === 'online' || status === 'buffering' || autoplayBlocked,
    })
  }, [hasRestoredSession, currentStation, status, autoplayBlocked])

  // When the browser blocks autoplay (e.g. after a reload), resume on the user's first click
  // anywhere on the page. Clicks on controls are left alone: they start or toggle playback
  // themselves, and resuming first would make a Play button immediately pause again.
  useEffect(() => {
    if (!autoplayBlocked || typeof document === 'undefined') return
    const handleClick = (event: MouseEvent) => {
      if (isInteractiveControl(event.target)) return
      play()
    }
    document.addEventListener('click', handleClick, true)
    return () => {
      document.removeEventListener('click', handleClick, true)
    }
  }, [autoplayBlocked, play])

  useEffect(() => {
    setActiveStreamState(currentStation?.id ?? null, status, failureReason)
  }, [currentStation?.id, status, failureReason])

  const { nowPlaying, streamInfo, trackHistory } = useNowPlaying({
    stationId: currentStation?.id ?? null,
    isPlaying,
  })

  useMediaSession({
    station: currentStation,
    nowPlaying,
    isPlaying,
    canPrev: !loading && !atStart,
    canNext: !loading && !atEnd,
    onPlay: play,
    onPause: pause,
    onPrev: playPrev,
    onNext: () => {
      void playNext()
    },
  })

  // Sync volume & mute whenever values change OR when <audio> mounts/remounts (e.g. CORS fallback)
  useEffect(() => {
    void audioKey
    if (!src) return
    const el = audioRef.current
    if (!el) return
    el.volume = volume
    el.muted = isMuted
  }, [volume, isMuted, src, audioKey, audioRef])

  useEffect(() => {
    if (playRequestId === handledPlayRequestIdRef.current) return
    if (!src || !audioRef.current) return
    handledPlayRequestIdRef.current = playRequestId
    const isSameSrc = lastSrcRef.current === src
    lastSrcRef.current = src
    if (isSameSrc && !audioRef.current.paused) return
    if (isSameSrc && status === 'offline') {
      retry()
      return
    }
    play()
  }, [playRequestId, src, audioRef, play, retry, status])

  return (
    <PlayerContext.Provider
      value={{
        currentStation,
        nowPlaying,
        streamInfo,
        trackHistory,
        visualizerMode,
        readFrequencyData,
        readTimeDomainData,
        readAudioEnergy,
        isDeckExpanded,
        setDeckExpanded,
        toggleDeckExpanded,
        playRequestId,
        status,
        failureReason,
        isPlaying,
        isBuffering,
        error,
        volume,
        isMuted,
        setCurrentStation,
        playStation,
        playOrPause,
        play,
        retry,
        pause,
        togglePlay,
        setVolume,
        toggleMute,
        playRandom,
        setQueue,
        playPrev,
        playNext,
        closePlayer,
        hasClosedPlayer,
        loading,
        randomLoading,
        activeCountryFilter: queueMeta.country,
        activeTagFilter: queueMeta.tag,
        atStart,
        atEnd,
      }}
    >
      {src && (
        <audio
          key={audioKey}
          ref={audioRef}
          src={src}
          crossOrigin={crossOrigin}
          preload="none"
          {...audioProps}
        />
      )}
      {children}
    </PlayerContext.Provider>
  )
}

export function usePlayer() {
  const ctx = useContext(PlayerContext)
  if (!ctx) throw new Error('usePlayer must be used within a PlayerProvider')
  return ctx
}
