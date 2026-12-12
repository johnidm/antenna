import {
  sanitizeMarkdownCell,
  sanitizeMarkdownCode,
  sanitizeSingleLineText,
} from '@/domain/github-issues'
import { toSafeHttpUrl } from '@/domain/station'

export const STATION_SUBMISSION_LABEL = 'station-submission'
export const MAX_STATION_NAME_LENGTH = 200
export const MAX_STATION_URL_LENGTH = 500
const MAX_STATION_COUNTRY_LENGTH = 100
const MAX_STATION_GENRE_LENGTH = 200

export type ValidatedStationSubmissionInput = {
  name: string
  streamUrl: string
  country: string
  genre: string
  homepageUrl?: string
  logoUrl?: string
}

/** What a caller sends; the validator still checks it at runtime. */
export type StationSubmissionInput = ValidatedStationSubmissionInput

function parseRequiredText(value: unknown, fieldName: string, maxLength: number): string {
  if (typeof value !== 'string') {
    throw new Error(`Invalid ${fieldName}`)
  }
  const cleaned = sanitizeSingleLineText(value, maxLength)
  if (!cleaned) {
    throw new Error(`${fieldName} is required`)
  }
  return cleaned
}

function parseHttpUrl(value: unknown, fieldName: string, required: true): string
function parseHttpUrl(value: unknown, fieldName: string, required: false): string | undefined
function parseHttpUrl(value: unknown, fieldName: string, required: boolean): string | undefined {
  if (value === undefined || value === null) {
    if (required) {
      throw new Error(`${fieldName} is required`)
    }
    return undefined
  }

  if (typeof value !== 'string') {
    throw new Error(`Invalid ${fieldName}`)
  }

  const trimmed = value.trim()
  if (trimmed === '') {
    if (required) {
      throw new Error(`${fieldName} is required`)
    }
    return undefined
  }

  if (trimmed.length > MAX_STATION_URL_LENGTH) {
    throw new Error(`${fieldName} is too long`)
  }

  const safeUrl = toSafeHttpUrl(trimmed)
  if (!safeUrl) {
    throw new Error(`Invalid ${fieldName}: expected an http:// or https:// URL`)
  }

  return safeUrl
}

export function validateStationSubmissionInput(raw: unknown): ValidatedStationSubmissionInput {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid station submission input')
  }

  const input = raw as Record<string, unknown>

  const name = parseRequiredText(input.name, 'name', MAX_STATION_NAME_LENGTH)
  const streamUrl = parseHttpUrl(input.streamUrl, 'streamUrl', true)
  const country = parseRequiredText(input.country, 'country', MAX_STATION_COUNTRY_LENGTH)
  const genre = parseRequiredText(input.genre, 'genre', MAX_STATION_GENRE_LENGTH)
  const homepageUrl = parseHttpUrl(input.homepageUrl, 'homepageUrl', false)
  const logoUrl = parseHttpUrl(input.logoUrl, 'logoUrl', false)

  return {
    name,
    streamUrl,
    country,
    genre,
    ...(homepageUrl !== undefined ? { homepageUrl } : {}),
    ...(logoUrl !== undefined ? { logoUrl } : {}),
  }
}

export function formatStationSubmissionIssueTitle(name: string, country: string): string {
  const cleanName = sanitizeSingleLineText(name, 120) || 'New station'
  const cleanCountry = sanitizeSingleLineText(country, 60)
  return cleanCountry
    ? `[Station Submission] ${cleanName} (${cleanCountry})`
    : `[Station Submission] ${cleanName}`
}

export function formatStationSubmissionIssueBody(
  input: ValidatedStationSubmissionInput,
  submittedAt: string,
): string {
  return [
    '### New Station Submission',
    '',
    '| Field | Value |',
    '| --- | --- |',
    `| Station Name | ${sanitizeMarkdownCell(input.name, MAX_STATION_NAME_LENGTH)} |`,
    `| Streaming URL | ${sanitizeMarkdownCode(input.streamUrl, MAX_STATION_URL_LENGTH)} |`,
    `| Country | ${sanitizeMarkdownCell(input.country, MAX_STATION_COUNTRY_LENGTH)} |`,
    `| Genre | ${sanitizeMarkdownCell(input.genre, MAX_STATION_GENRE_LENGTH)} |`,
    `| Website | ${sanitizeMarkdownCode(input.homepageUrl, MAX_STATION_URL_LENGTH)} |`,
    `| Logo | ${sanitizeMarkdownCode(input.logoUrl, MAX_STATION_URL_LENGTH)} |`,
    '',
    `**Submitted At:** ${submittedAt}`,
  ].join('\n')
}
