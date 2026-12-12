import { POPULAR_GENRES } from '@/domain/genres'
import { sanitizeSingleLineText } from '@/domain/github-issues'
import { type CountrySummary, toSafeHttpUrl } from '@/domain/station'
import { MAX_STATION_NAME_LENGTH, MAX_STATION_URL_LENGTH } from '@/domain/station-submission'

export const MAX_EXTRACTION_INPUT_LENGTH = 1000
const MAX_EXTRACTED_GENRES = 5
const MAX_GENRE_LENGTH = 40
const MAX_COUNTRY_LENGTH = 100

/** What the model returns, before any of it is trusted. */
export type RawStationExtraction = {
  name: string | null
  streamUrl: string | null
  country: string | null
  countryCode: string | null
  genres: string[]
  homepageUrl: string | null
  logoUrl: string | null
}

/** Only the fields that were found. */
export type StationExtraction = {
  name?: string
  streamUrl?: string
  country?: string
  genres?: string[]
  homepageUrl?: string
  logoUrl?: string
}

export type StationExtractionResult =
  | { ok: true; station: StationExtraction; unreadableUrls: string[] }
  | { ok: false; error: string }

export function validateStationExtractionInput(raw: unknown): { content: string } {
  const content =
    raw !== null && typeof raw === 'object' && 'content' in raw ? raw.content : undefined
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('Paste some station details first')
  }
  if (content.length > MAX_EXTRACTION_INPUT_LENGTH) {
    throw new Error(`Station details are limited to ${MAX_EXTRACTION_INPUT_LENGTH} characters`)
  }
  return { content: content.trim() }
}

/** Every http(s) and `www.` address in a text, without trailing punctuation. */
export function extractUrls(text: string): string[] {
  const urls = new Set<string>()
  for (const [match] of text.matchAll(/(?:https?:\/\/|\bwww\.)[^\s<>"'`]+/gi)) {
    const trimmed = match.replace(/[.,;:!?)\]}]+$/, '')
    const url = toSafeHttpUrl(/^www\./i.test(trimmed) ? `https://${trimmed}` : trimmed)
    if (url) urls.add(url)
  }
  return [...urls]
}

/** A home page may be written as a bare domain, such as "visit radio.example". */
function mentionsDomain(url: URL, text: string): boolean {
  if (url.pathname !== '/' || url.search || url.hash) return false
  const host = url.host.replace(/^www\./, '').replaceAll('.', '\\.')
  return new RegExp(`(^|[\\s(])(www\\.)?${host}(?![\\w-]|\\.\\w)`, 'i').test(text)
}

function normalizeName(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()
}

function matchCountry(
  raw: RawStationExtraction,
  countries: readonly CountrySummary[],
): string | undefined {
  const name = sanitizeSingleLineText(raw.country ?? '', MAX_COUNTRY_LENGTH)
  const code = (raw.countryCode ?? '').trim().toUpperCase()
  const match =
    countries.find((item) => name && normalizeName(item.name) === normalizeName(name)) ??
    countries.find((item) => code && item.code === code)
  return match?.name ?? (name || undefined)
}

/** Lowercase genre names, spelled like the catalog's tag when it is a popular one. */
function matchGenres(genres: readonly string[]): string[] {
  const matched = new Set<string>()
  for (const genre of genres) {
    // Commas would split one genre into two in the submitted list.
    const cleaned = sanitizeSingleLineText(genre.replaceAll(',', ' '), MAX_GENRE_LENGTH)
      .replace(/\s+/g, ' ')
      .toLowerCase()
    if (!cleaned) continue
    const key = normalizeName(cleaned)
    const popular = POPULAR_GENRES.find(
      (item) => normalizeName(item.label) === key || item.tag === key,
    )
    matched.add(popular?.tag ?? cleaned)
  }
  return [...matched].slice(0, MAX_EXTRACTED_GENRES)
}

/**
 * Turns model output into form values. A URL is kept only when it appears in the
 * material the model was given, so an invented address never reaches the form.
 */
export function normalizeStationExtraction(
  raw: RawStationExtraction,
  context: { sourceText: string; countries: readonly CountrySummary[] },
): StationExtraction {
  const knownUrls = new Set(extractUrls(context.sourceText))

  const groundedUrl = (value: string | null, allowDomain = false): string | undefined => {
    const url = toSafeHttpUrl(value)
    if (!url || url.length > MAX_STATION_URL_LENGTH) return undefined
    if (knownUrls.has(url)) return url
    return allowDomain && mentionsDomain(new URL(url), context.sourceText) ? url : undefined
  }

  const name = sanitizeSingleLineText(raw.name ?? '', MAX_STATION_NAME_LENGTH)
  const streamUrl = groundedUrl(raw.streamUrl)
  const country = matchCountry(raw, context.countries)
  const genres = matchGenres(raw.genres)
  const homepageUrl = groundedUrl(raw.homepageUrl, true)
  const logoUrl = groundedUrl(raw.logoUrl)

  return {
    ...(name ? { name } : {}),
    ...(streamUrl ? { streamUrl } : {}),
    ...(country ? { country } : {}),
    ...(genres.length > 0 ? { genres } : {}),
    ...(homepageUrl ? { homepageUrl } : {}),
    ...(logoUrl ? { logoUrl } : {}),
  }
}
