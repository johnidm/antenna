import { OG_IMAGE_URL, SITE_URL } from '@/config/meta'
import {
  API_DEFAULT_PAGE_SIZE,
  clampPageSize,
  isValidStationId,
  MAX_PAGE_SIZE,
} from '@/domain/pagination'

export type Station = {
  id: string
  name: string
  country: string | null
  countryCode: string | null
  language: string | null
  streamUrl: string | null
  homepageUrl: string | null
  logoUrl: string | null
  tags: string[]
}

export type CountrySummary = {
  name: string
  code: string | null
  stationCount: number
}

function toNullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

/**
 * Re-validates a `Station`-shaped value parsed from untrusted JSON (e.g. localStorage),
 * guarding against corrupted or stale data that no longer matches the current shape.
 */
export function sanitizeStation(raw: unknown): Station | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return null
  }

  const record = raw as Record<string, unknown>
  if (typeof record.id !== 'string' || typeof record.name !== 'string') {
    return null
  }

  const id = record.id.trim()
  const name = record.name.trim()
  if (!id || !name) {
    return null
  }

  const tags = Array.isArray(record.tags)
    ? record.tags.filter((tag): tag is string => typeof tag === 'string')
    : []

  return {
    id,
    name,
    country: toNullableString(record.country),
    countryCode: toNullableString(record.countryCode),
    language: toNullableString(record.language),
    streamUrl: toNullableString(record.streamUrl),
    homepageUrl: toNullableString(record.homepageUrl),
    logoUrl: toNullableString(record.logoUrl),
    tags,
  }
}

const SORT_FIELDS = ['name', 'country'] as const
const ORDER_VALUES = ['asc', 'desc'] as const

export type SortField = (typeof SORT_FIELDS)[number]
export type Order = (typeof ORDER_VALUES)[number]

export const MAX_QUERY_LENGTH = 200
export const MAX_FILTER_LENGTH = 100

export type ValidatedFetchStationsInput = {
  query?: string
  cursorId?: string
  pageSize: number
  country?: string
  countryCode?: string
  tag?: string
}

export type ValidatedStationIdInput = {
  id: string
}

export type GenreCount = {
  tag: string
  stationCount: number
}

export type ValidatedCountryCodeInput = {
  code: string
}

/**
 * Country pages with fewer than this many stations are treated as thin: they are
 * served with `noindex` and left out of the sitemap. Shared by the route head and
 * the sitemap handler so both agree.
 */
export const MIN_INDEXABLE_COUNTRY_STATIONS = 5

export type ValidatedFetchRandomStationInput = {
  country?: string
  countryCode?: string
  tag?: string
  excludeId?: string
}

export function parseSortField(raw: string | null | undefined): SortField {
  if (raw && (SORT_FIELDS as readonly string[]).includes(raw)) {
    return raw as SortField
  }
  return 'name'
}

export function parseOrder(raw: string | null | undefined): Order {
  if (raw && (ORDER_VALUES as readonly string[]).includes(raw)) {
    return raw as Order
  }
  return 'asc'
}

export function normalizeOptionalText(
  value: string | null | undefined,
  maxLength: number,
): string | undefined {
  if (value === undefined || value === null) return undefined
  const trimmed = value.trim()
  if (trimmed === '') return undefined
  return trimmed.slice(0, maxLength)
}

function parseStrictOptionalText(
  value: unknown,
  fieldName: string,
  maxLength: number,
): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') {
    throw new Error(`Invalid ${fieldName}`)
  }
  return normalizeOptionalText(value, maxLength)
}

export const COUNTRY_CODE_PATTERN = /^[A-Z]{2}$/

function parseStrictOptionalCountryCode(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (typeof value !== 'string') {
    throw new Error('Invalid countryCode')
  }
  const normalized = value.trim().toUpperCase()
  if (normalized === '') return undefined
  if (!COUNTRY_CODE_PATTERN.test(normalized)) {
    throw new Error('Invalid countryCode')
  }
  return normalized
}

export function validateFetchStationsInput(raw: unknown): ValidatedFetchStationsInput {
  if (raw === undefined || raw === null) {
    return { pageSize: API_DEFAULT_PAGE_SIZE }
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

  const countryCode = parseStrictOptionalCountryCode(input.countryCode)
  const tag = parseStrictOptionalText(input.tag, 'tag', MAX_FILTER_LENGTH)

  return {
    query: parseStrictOptionalText(input.query, 'query', MAX_QUERY_LENGTH),
    country: parseStrictOptionalText(input.country, 'country', MAX_FILTER_LENGTH),
    ...(countryCode !== undefined ? { countryCode } : {}),
    ...(tag !== undefined ? { tag } : {}),
    cursorId,
    pageSize: clampPageSize(input.pageSize, API_DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
  }
}

export function validateCountryCodeInput(raw: unknown): ValidatedCountryCodeInput {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid country request input')
  }

  const { code } = raw as Record<string, unknown>
  const normalized = parseStrictOptionalCountryCode(code)
  if (normalized === undefined) {
    throw new Error('Invalid country code')
  }

  return { code: normalized }
}

export function validateStationIdInput(raw: unknown): ValidatedStationIdInput {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid station request input')
  }

  const { id } = raw as Record<string, unknown>
  if (!isValidStationId(id)) {
    throw new Error('Invalid station id')
  }

  return { id }
}

export function validateFetchRandomStationInput(raw: unknown): ValidatedFetchRandomStationInput {
  if (raw === undefined || raw === null) {
    return {}
  }

  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid random station request input')
  }

  const input = raw as Record<string, unknown>
  const country = parseStrictOptionalText(input.country, 'country', MAX_FILTER_LENGTH)
  const countryCode = parseStrictOptionalCountryCode(input.countryCode)
  const tag = parseStrictOptionalText(input.tag, 'tag', MAX_FILTER_LENGTH)

  let excludeId: string | undefined
  if (input.excludeId !== undefined && input.excludeId !== null && input.excludeId !== '') {
    if (!isValidStationId(input.excludeId)) {
      throw new Error('Invalid excludeId')
    }
    excludeId = input.excludeId
  }

  return {
    ...(country !== undefined ? { country } : {}),
    ...(countryCode !== undefined ? { countryCode } : {}),
    ...(tag !== undefined ? { tag } : {}),
    ...(excludeId !== undefined ? { excludeId } : {}),
  }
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

export function getSafeHttpHost(url: string | null | undefined): string | null {
  const safe = toSafeHttpUrl(url)
  if (!safe) return null
  try {
    return new URL(safe).hostname
  } catch {
    return null
  }
}

export function buildStationShareUrl(stationId: string): string {
  return `${SITE_URL}/stations/${stationId}`
}

export function buildCountryPageUrl(countryCode: string): string {
  return `${SITE_URL}/countries/${countryCode.toLowerCase()}`
}

const OG_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])

export function resolveOgImageUrl(logoUrl: string | null | undefined): string {
  const safe = toSafeHttpUrl(logoUrl)
  if (!safe) return OG_IMAGE_URL

  try {
    const pathname = new URL(safe).pathname.toLowerCase()
    const ext = pathname.slice(pathname.lastIndexOf('.'))
    return OG_IMAGE_EXTENSIONS.has(ext) ? safe : OG_IMAGE_URL
  } catch {
    return OG_IMAGE_URL
  }
}
