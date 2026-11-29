import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { fetchStations } from '@/server/functions/stations.fn'
import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { Station } from '@/domain/station'

const MAX_CONTINUATION_PAGES = 3

export type PlayerQueueMeta = {
  query?: string
  country?: string
  hasMore: boolean
  lastCursorId?: string
}

type PlayerContextValue = {
  currentStation: Station | null
  setCurrentStation: (station: Station | null) => void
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
  const [queue, setQueueState] = useState<Station[]>([])
  const [queueMeta, setQueueMeta] = useState<PlayerQueueMeta>(EMPTY_META)
  const [loading, setLoading] = useState(false)

  const currentIndex = currentStation
    ? queue.findIndex((station) => station.id === currentStation.id)
    : -1

  const atStart = !currentStation || currentIndex <= 0
  const atEnd =
    !currentStation ||
    (currentIndex === -1
      ? queue.length === 0
      : currentIndex >= queue.length - 1 && !queueMeta.hasMore)

  const setCurrentStation = useCallback((station: Station | null) => {
    setCurrentStationState(station)
  }, [])

  const setQueue = useCallback((playableStations: Station[], meta: PlayerQueueMeta) => {
    setQueueState(playableStations.filter((station) => Boolean(station.streamUrl)))
    setQueueMeta(meta)
  }, [])

  const playPrev = useCallback(() => {
    if (loading || currentIndex <= 0) return
    const prev = queue[currentIndex - 1]
    if (prev) {
      setCurrentStationState(prev)
    }
  }, [currentIndex, loading, queue])

  const playNext = useCallback(async () => {
    if (!currentStation || loading) return

    if (currentIndex === -1) {
      if (queue.length > 0) {
        setCurrentStationState(queue[0])
      }
      return
    }

    if (currentIndex < queue.length - 1) {
      setCurrentStationState(queue[currentIndex + 1])
      return
    }

    if (!queueMeta.hasMore || !queueMeta.lastCursorId) return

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
            cursorId,
            pageSize: UI_PAGE_SIZE,
          },
        })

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

      setQueueMeta((prev) => ({
        ...prev,
        hasMore,
        lastCursorId: cursorId,
      }))

      if (appendedPlayable.length > 0) {
        setQueueState((prev) => [...prev, ...appendedPlayable])
        setCurrentStationState(appendedPlayable[0])
      }
    } catch (error) {
      console.error('[PlayerProvider.playNext] Unexpected error loading next page:', error)
    } finally {
      setLoading(false)
    }
  }, [currentIndex, currentStation, loading, queue, queueMeta])

  return (
    <PlayerContext.Provider
      value={{
        currentStation,
        setCurrentStation,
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
