import { DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE } from '@/lib/pagination'

const MAX_QUERY_LENGTH = 200
const MAX_FILTER_LENGTH = 100

const SAFE_STATION_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

type ValidatedFetchStationsInput = {
  query?: string
  cursorId?: string
  pageSize: number
  country?: string
}

function isValidStationId(value: unknown): value is string {
  return typeof value === 'string' && SAFE_STATION_ID_PATTERN.test(value)
}

export function clampPageSize(
  raw: unknown,
  defaultSize = DEFAULT_PAGE_SIZE,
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

function parseOptionalText(value: unknown, fieldName: string, maxLength: number): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') {
    throw new Error(`Invalid ${fieldName}`)
  }
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  return trimmed.slice(0, maxLength)
}

export function validateFetchStationsInput(raw: unknown): ValidatedFetchStationsInput {
  if (raw === undefined || raw === null) {
    return { pageSize: DEFAULT_PAGE_SIZE }
  }

  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid stations request input')
  }

  const input = raw as Record<string, unknown>

  let cursorId: string | undefined
  if (input.cursorId !== undefined && input.cursorId !== null && input.cursorId !== '') {
    if (!isValidStationId(input.cursorId)) {
      throw new Error('Invalid cursorId')
    }
    cursorId = input.cursorId
  }

  return {
    query: parseOptionalText(input.query, 'query', MAX_QUERY_LENGTH),
    country: parseOptionalText(input.country, 'country', MAX_FILTER_LENGTH),
    cursorId,
    pageSize: clampPageSize(input.pageSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
  }
}

export function validateStationIdInput(raw: unknown): { id: string } {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error('Invalid station id input')
  }

  const id = (raw as Record<string, unknown>).id
  if (!isValidStationId(id)) {
    throw new Error('Invalid station id')
  }

  return { id }
}

export function toSafeHttpUrl(raw: string | null | undefined): string | null {
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed) return null

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href
    }
    return null
  } catch {
    return null
  }
}
