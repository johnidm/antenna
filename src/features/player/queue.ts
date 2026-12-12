import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { FetchStationsInput, Station } from '@/domain/station'
import type { StationPage } from '@/features/stations/station-list'

/** How many further pages Next will ask for before it stops and waits for another press. */
export const MAX_CONTINUATION_PAGES = 3

export type QueueFilters = Pick<FetchStationsInput, 'query' | 'country' | 'countryCode' | 'tag'>

/** The station list the listener just played from, detached from later browsing. */
export type QueueSource = {
  items: readonly Station[]
  filters?: QueueFilters
  hasMore: boolean
  /** Recommendations have no cursor. Next must not continue them. */
  randomSample?: boolean
}

export type QueueSnapshot = {
  items: readonly Station[]
  filters: QueueFilters
  hasMore: boolean
  loading: boolean
}

export type QueueStep =
  | { kind: 'play'; station: Station }
  | { kind: 'end' }
  | { kind: 'stale' }
  | { kind: 'failed' }

type CreateQueueOptions = {
  fetchPage: (input: FetchStationsInput) => Promise<StationPage>
}

const EMPTY_FILTERS: QueueFilters = {}

function definedFilters(filters: QueueFilters | undefined): QueueFilters {
  if (!filters) return EMPTY_FILTERS
  const next: QueueFilters = {}
  if (filters.query) next.query = filters.query
  if (filters.country) next.country = filters.country
  if (filters.countryCode) next.countryCode = filters.countryCode
  if (filters.tag) next.tag = filters.tag
  return next
}

function findInHand(
  items: readonly Station[],
  currentId: string,
  isOffline: (stationId: string) => boolean,
): Station | null {
  const index = items.findIndex((station) => station.id === currentId)
  const start = index === -1 ? 0 : index + 1
  for (let i = start; i < items.length; i++) {
    const candidate = items[i]
    if (candidate && !isOffline(candidate.id)) return candidate
  }
  return null
}

/**
 * The station list Next follows. Adopting replaces it; browsing does not.
 * Another page is asked for through `fetchPage`, the same port a station list uses.
 */
export function createQueue({ fetchPage }: CreateQueueOptions) {
  let items: readonly Station[] = []
  let filters: QueueFilters = EMPTY_FILTERS
  let hasMore = false
  let cursorId: string | undefined
  let loading = false
  let generation = 0
  let snapshot: QueueSnapshot = { items, filters, hasMore, loading }
  const listeners = new Set<() => void>()

  const publish = () => {
    snapshot = { items, filters, hasMore, loading }
    for (const listener of listeners) listener()
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => snapshot,
    adopt(source: QueueSource) {
      generation += 1
      loading = false
      // Cursor is the last catalog row, including stations that cannot play.
      cursorId = source.items.at(-1)?.id
      items = source.items.filter((station) => Boolean(station.streamUrl))
      filters = definedFilters(source.filters)
      hasMore = source.randomSample ? false : Boolean(source.hasMore && cursorId)
      publish()
    },
    /** Drops an in-flight page so it cannot change the queue. */
    invalidate() {
      generation += 1
      if (!loading) return
      loading = false
      publish()
    },
    /** True when Next has a station in hand or another page to ask for. */
    hasNext(currentId: string | null, isOffline: (stationId: string) => boolean): boolean {
      if (!currentId) return false
      if (findInHand(items, currentId, isOffline)) return true
      return hasMore && Boolean(cursorId)
    },
    /** Next playable station already adopted, skipping offline ones. */
    inHand(currentId: string | null, isOffline: (stationId: string) => boolean): Station | null {
      if (!currentId) return null
      return findInHand(items, currentId, isOffline)
    },
    /**
     * Asks for further pages when nothing in hand can play.
     * A newer adopt, or `isStale`, drops the page.
     */
    async continue(
      isOffline: (stationId: string) => boolean,
      isStale: () => boolean,
    ): Promise<QueueStep> {
      if (loading || !hasMore || !cursorId) return { kind: 'end' }

      const started = generation
      loading = true
      publish()

      try {
        let pageCursor: string | undefined = cursorId
        // `hasMore` is narrowed to `true` above; keep a boolean so later pages can end the queue.
        let pageHasMore = Boolean(hasMore)
        const existingIds = new Set(items.map((station) => station.id))
        const appended: Station[] = []

        for (
          let attempt = 0;
          attempt < MAX_CONTINUATION_PAGES && pageHasMore && pageCursor;
          attempt++
        ) {
          let page: StationPage
          try {
            page = await fetchPage({
              ...filters,
              cursorId: pageCursor,
              pageSize: UI_PAGE_SIZE,
            })
          } catch (error) {
            console.error('[Queue.continue] Unexpected error loading next page:', error)
            return generation === started && !isStale() ? { kind: 'failed' } : { kind: 'stale' }
          }

          if (generation !== started || isStale()) return { kind: 'stale' }
          if (!page.ok) {
            console.error('[Queue.continue] Failed to load next page:', page.error)
            return { kind: 'failed' }
          }

          const lastRaw = page.items.at(-1)
          pageCursor = lastRaw?.id
          pageHasMore = page.hasMore && Boolean(pageCursor)

          for (const item of page.items) {
            if (item.streamUrl && !existingIds.has(item.id) && !isOffline(item.id)) {
              existingIds.add(item.id)
              appended.push(item)
            }
          }

          if (appended.length > 0) break
        }

        if (generation !== started || isStale()) return { kind: 'stale' }

        hasMore = pageHasMore
        cursorId = pageCursor
        if (appended.length > 0) {
          items = [...items, ...appended]
          return { kind: 'play', station: appended[0] }
        }
        return { kind: 'end' }
      } finally {
        if (generation === started) {
          loading = false
          publish()
        }
      }
    },
  }
}
