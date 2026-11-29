export const DEFAULT_PAGE_SIZE = 20
export const MAX_PAGE_SIZE = 100

const MAX_CURSOR_LENGTH = 128
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/
const DECODED_CURSOR_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

export const encodeCursor = (id: string): string => btoa(id)

export const decodeCursor = (cursor: string): string => {
  if (
    typeof cursor !== 'string' ||
    cursor.length === 0 ||
    cursor.length > MAX_CURSOR_LENGTH ||
    !BASE64_PATTERN.test(cursor)
  ) {
    throw new Error('Invalid cursor')
  }

  const decoded = atob(cursor)
  if (!DECODED_CURSOR_ID_PATTERN.test(decoded)) {
    throw new Error('Invalid cursor')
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
