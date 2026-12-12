import { UI_PAGE_SIZE } from '@/domain/pagination'
import type { FetchStationsInput, Station } from '@/domain/station'

type StationListFilters = Pick<FetchStationsInput, 'query' | 'country' | 'countryCode' | 'tag'>

/** One page as the server answers it. */
export type StationPage =
  | { ok: true; items: Station[]; hasMore: boolean }
  | { ok: false; error: string }

export type StationListSnapshot = {
  items: Station[]
  hasMore: boolean
  /** True until the first page arrives. */
  loading: boolean
  loadingMore: boolean
  error: string | null
}

export type StationList = {
  /** True when there are no filters, so every page is a fresh random sample. */
  randomSample: boolean
  subscribe: (listener: () => void) => () => void
  getSnapshot: () => StationListSnapshot
  /** Fetches the first page. Does nothing when the list was seeded or has already started. */
  load: () => Promise<void>
  /** Appends the next page. Does nothing while one is loading or when there is no more. */
  loadMore: () => Promise<void>
}

type CreateStationListOptions = {
  filters: StationListFilters
  /** A first page that is already loaded, such as a server-rendered one. */
  seed?: StationPage
  fetchPage: (input: FetchStationsInput) => Promise<StationPage>
}

const LOAD_FAILED = 'Failed to load stations'

function firstSnapshot(seed: StationPage | undefined): StationListSnapshot {
  const idle = { items: [], hasMore: false, loading: false, loadingMore: false, error: null }
  if (!seed) return { ...idle, loading: true }
  if (!seed.ok) return { ...idle, error: seed.error }
  return { ...idle, items: seed.items, hasMore: seed.hasMore }
}

/**
 * Stations for one set of filters, loaded page by page. New filters mean a new list, so a
 * late response can only ever change the list that asked for it.
 */
export function createStationList({
  filters,
  seed,
  fetchPage,
}: CreateStationListOptions): StationList {
  const { query, country, countryCode, tag } = filters
  const randomSample = !query && !country && !countryCode && !tag
  const listeners = new Set<() => void>()
  let snapshot = firstSnapshot(seed)
  let started = seed !== undefined

  const update = (change: Partial<StationListSnapshot>) => {
    snapshot = { ...snapshot, ...change }
    for (const listener of listeners) listener()
  }

  const request = async (cursorId?: string): Promise<StationPage> => {
    try {
      return await fetchPage({
        ...filters,
        ...(cursorId ? { cursorId } : {}),
        pageSize: UI_PAGE_SIZE,
      })
    } catch {
      return { ok: false, error: LOAD_FAILED }
    }
  }

  return {
    randomSample,
    subscribe(listener) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    getSnapshot: () => snapshot,
    async load() {
      if (started) return
      started = true
      const page = await request()
      update(
        page.ok
          ? { items: page.items, hasMore: page.hasMore, loading: false }
          : { error: page.error, loading: false },
      )
    },
    async loadMore() {
      const { items, hasMore, loadingMore } = snapshot
      const last = items.at(-1)
      if (loadingMore || !hasMore || !last) return

      update({ loadingMore: true, error: null })
      // A random sample has no order to continue from.
      const page = await request(randomSample ? undefined : last.id)
      if (!page.ok) {
        update({ error: page.error, loadingMore: false })
        return
      }

      // Random samples can overlap with what is already listed.
      const shownIds = new Set(items.map((station) => station.id))
      const added = page.items.filter((station) => !shownIds.has(station.id))
      update({
        items: [...items, ...added],
        hasMore: page.hasMore && added.length > 0,
        loadingMore: false,
      })
    },
  }
}
