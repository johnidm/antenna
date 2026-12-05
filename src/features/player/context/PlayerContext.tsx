import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react'
import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { Station } from '@/domain/station'
import { recordStationPlayed } from '@/features/history/historyStore'
import { useStreamStatusSnapshot } from '@/features/player/hooks/useStreamStatus'
import { isStationMarkedOffline } from '@/features/player/streamStatusStore'
import { fetchRandomStation, fetchStations } from '@/server/functions/stations.fn'

const MAX_CONTINUATION_PAGES = 3

function findPrevPlayableIndex(
  queue: Station[],
  fromIndex: number,
  offlineIds: ReadonlySet<string>,
): number {
  for (let i = fromIndex - 1; i >= 0; i--) {
    if (!offlineIds.has(queue[i].id)) return i
  }
  return -1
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
  tag?: string
  hasMore: boolean
  lastCursorId?: string
}

type PlayerContextValue = {
  currentStation: Station | null
  playRequestId: number
  setCurrentStation: (station: Station | null) => void
  playStation: (station: Station) => void
  playRandom: (filters?: { country?: string; tag?: string }) => Promise<void>
  setQueue: (playableStations: Station[], meta: PlayerQueueMeta) => void
  playPrev: () => void
  playNext: () => Promise<void>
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
  const queueGenerationRef = useRef(0)
  const playbackIntentRef = useRef(0)
  const randomLoadingRef = useRef(false)
  const { offlineStationIds } = useStreamStatusSnapshot()

  const currentIndex = currentStation
    ? queue.findIndex((station) => station.id === currentStation.id)
    : -1

  const prevIndex =
    currentStation && currentIndex > 0
      ? findPrevPlayableIndex(queue, currentIndex, offlineStationIds)
      : -1
  const nextIndex = currentStation
    ? findNextPlayableIndex(queue, currentIndex, offlineStationIds)
    : -1

  const atStart = !currentStation || prevIndex === -1
  const atEnd = !currentStation || (nextIndex === -1 && !queueMeta.hasMore)

  const requestPlay = useCallback((station: Station) => {
    recordStationPlayed(station)
    setPlayRequestId((prev) => prev + 1)
  }, [])

  const setCurrentStation = useCallback((station: Station | null) => {
    setCurrentStationState(station)
  }, [])

  const playStation = useCallback(
    (station: Station) => {
      if (!station.streamUrl) return
      playbackIntentRef.current += 1
      setCurrentStationState(station)
      requestPlay(station)
    },
    [requestPlay],
  )

  const playRandom = useCallback(
    async (filters?: { country?: string; tag?: string }) => {
      if (randomLoadingRef.current) return

      const country = filters !== undefined ? filters.country : queueMeta.country
      const tag = filters !== undefined ? filters.tag : queueMeta.tag
      const excludeId = currentStation?.id

      const intent = ++playbackIntentRef.current
      randomLoadingRef.current = true
      setRandomLoading(true)

      try {
        const res = await fetchRandomStation({
          data: {
            ...(country ? { country } : {}),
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
    [currentStation?.id, queueMeta.country, queueMeta.tag, requestPlay],
  )

  const setQueue = useCallback((playableStations: Station[], meta: PlayerQueueMeta) => {
    queueGenerationRef.current += 1
    setLoading(false)
    setQueueState(playableStations.filter((station) => Boolean(station.streamUrl)))
    setQueueMeta(meta)
  }, [])

  const playPrev = useCallback(() => {
    if (loading || currentIndex <= 0) return
    for (let i = currentIndex - 1; i >= 0; i--) {
      const candidate = queue[i]
      if (candidate && !isStationMarkedOffline(candidate.id)) {
        playbackIntentRef.current += 1
        setCurrentStationState(candidate)
        requestPlay(candidate)
        return
      }
    }
  }, [currentIndex, loading, queue, requestPlay])

  const playNext = useCallback(async () => {
    if (!currentStation || loading) return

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
            ...(queueMeta.tag ? { tag: queueMeta.tag } : {}),
            cursorId,
            pageSize: UI_PAGE_SIZE,
          },
        })

        if (generation !== queueGenerationRef.current) return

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

      if (generation !== queueGenerationRef.current) return

      setQueueMeta((prev) => ({
        ...prev,
        hasMore,
        lastCursorId: cursorId,
      }))

      if (appendedPlayable.length > 0) {
        playbackIntentRef.current += 1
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
  }, [currentIndex, currentStation, loading, queue, queueMeta, requestPlay])

  return (
    <PlayerContext.Provider
      value={{
        currentStation,
        playRequestId,
        setCurrentStation,
        playStation,
        playRandom,
        setQueue,
        playPrev,
        playNext,
        loading,
        randomLoading,
        activeCountryFilter: queueMeta.country,
        activeTagFilter: queueMeta.tag,
        atStart,
        atEnd,
      }}
    >
      {children}
    </PlayerContext.Provider>
  )
}

export function usePlayer() {
  const ctx = useContext(PlayerContext)
  if (!ctx) throw new Error('usePlayer must be used within a PlayerProvider')
  return ctx
}
