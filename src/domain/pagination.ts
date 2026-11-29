export const API_DEFAULT_PAGE_SIZE = 20
export const UI_PAGE_SIZE = 32
export const MAX_PAGE_SIZE = 100

export class InvalidCursorError extends Error {
  constructor(message = 'Invalid cursor') {
    super(message)
    this.name = 'InvalidCursorError'
  }
}

const MAX_CURSOR_LENGTH = 128
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/
const SAFE_STATION_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export function isValidStationId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_STATION_ID_PATTERN.test(value)
}

export function clampPageSize(
  raw: unknown,
  defaultSize = API_DEFAULT_PAGE_SIZE,
  maxSize = MAX_PAGE_SIZE,
): number {
  if (raw === undefined || raw === null || raw === '') {
    return defaultSize
  }

  const parsed = typeof raw === 'number' ? raw : Number(raw)
  if (!Number.isFinite(parsed)) {
    return defaultSize
  }

  return Math.min(Math.max(1, Math.trunc(parsed)), maxSize)
}

export const encodeCursor = (id: string): string => btoa(id)

export const decodeCursor = (cursor: string): string => {
  if (
    typeof cursor !== 'string' ||
    cursor.length === 0 ||
    cursor.length > MAX_CURSOR_LENGTH ||
    !BASE64_PATTERN.test(cursor)
  ) {
    throw new InvalidCursorError()
  }

  let decoded: string
  try {
    decoded = atob(cursor)
  } catch {
    throw new InvalidCursorError()
  }

  if (!isValidStationId(decoded)) {
    throw new InvalidCursorError()
  }

  return decoded
}

export const buildNextPageUrl = (currentUrl: URL, nextCursor: string | null): string | null => {
  if (!nextCursor) return null
  const url = new URL(currentUrl.toString())
  url.searchParams.delete('before')
  url.searchParams.set('cursor', nextCursor)
  return url.toString()
}

export const buildPrevPageUrl = (currentUrl: URL, prevCursor: string | null): string | null => {
  if (!prevCursor) return null
  const url = new URL(currentUrl.toString())
  url.searchParams.delete('cursor')
  url.searchParams.set('before', prevCursor)
  return url.toString()
}

export type PaginatedResponse<T> = {
  data: T[]
  pagination: {
    nextCursor: string | null
    nextPage: string | null
    prevPage: string | null
    hasMore: boolean
    pageSize: number
  }
}
