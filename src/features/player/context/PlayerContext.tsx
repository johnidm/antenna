import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react'
import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { Station } from '@/domain/station'
import { recordStationPlayed } from '@/features/history/historyStore'
import { fetchStations } from '@/server/functions/stations.fn'

const MAX_CONTINUATION_PAGES = 3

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
  setQueue: (playableStations: Station[], meta: PlayerQueueMeta) => void
  playPrev: () => void
  playNext: () => Promise<void>
  loading: boolean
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
  const queueGenerationRef = useRef(0)

  const currentIndex = currentStation
    ? queue.findIndex((station) => station.id === currentStation.id)
    : -1

  const atStart = !currentStation || currentIndex <= 0
  const atEnd =
    !currentStation ||
    (currentIndex === -1
      ? queue.length === 0
      : currentIndex >= queue.length - 1 && !queueMeta.hasMore)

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
      setCurrentStationState(station)
      requestPlay(station)
    },
    [requestPlay],
  )

  const setQueue = useCallback((playableStations: Station[], meta: PlayerQueueMeta) => {
    queueGenerationRef.current += 1
    setLoading(false)
    setQueueState(playableStations.filter((station) => Boolean(station.streamUrl)))
    setQueueMeta(meta)
  }, [])

  const playPrev = useCallback(() => {
    if (loading || currentIndex <= 0) return
    const prev = queue[currentIndex - 1]
    if (prev) {
      setCurrentStationState(prev)
      requestPlay(prev)
    }
  }, [currentIndex, loading, queue, requestPlay])

  const playNext = useCallback(async () => {
    if (!currentStation || loading) return

    if (currentIndex === -1) {
      if (queue.length > 0) {
        setCurrentStationState(queue[0])
        requestPlay(queue[0])
      }
      return
    }

    if (currentIndex < queue.length - 1) {
      setCurrentStationState(queue[currentIndex + 1])
      requestPlay(queue[currentIndex + 1])
      return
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
          if (item.streamUrl && !existingIds.has(item.id)) {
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
        setQueue,
        playPrev,
        playNext,
        loading,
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
