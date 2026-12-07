import {
  formatMarkdownBlockquote,
  sanitizeMarkdownCell,
  sanitizeMarkdownCode,
  sanitizeSingleLineText,
  stripControlChars,
} from '@/domain/github-issues'
import { isValidStationId } from '@/domain/pagination'
import type { Station } from '@/domain/station'

export const STATION_REPORT_REASONS = [
  'stream_unavailable',
  'incorrect_station',
  'wrong_logo',
  'incorrect_metadata',
  'permanently_closed',
] as const

export type StationReportReason = (typeof STATION_REPORT_REASONS)[number]

type StationReportReasonMeta = {
  label: string
  description: string
  detailsPlaceholder: string
  githubLabel: string
}

export const STATION_REPORT_REASON_META: Record<StationReportReason, StationReportReasonMeta> = {
  stream_unavailable: {
    label: 'Stream unavailable',
    description: 'Audio fails to load, drops out, or plays silence.',
    detailsPlaceholder: 'Optional: mention when it stopped working or an alternative stream URL...',
    githubLabel: 'report:stream-unavailable',
  },
  incorrect_station: {
    label: 'Incorrect station',
    description: 'Stream plays a different radio station than listed.',
    detailsPlaceholder: 'Optional: tell us which station is actually playing...',
    githubLabel: 'report:incorrect-station',
  },
  wrong_logo: {
    label: 'Wrong logo',
    description: 'Logo is broken, outdated, or belongs to another station.',
    detailsPlaceholder: 'Optional: share a link to the official logo or describe the issue...',
    githubLabel: 'report:wrong-logo',
  },
  incorrect_metadata: {
    label: 'Incorrect metadata',
    description: 'Wrong name, country, language, tags, or homepage link.',
    detailsPlaceholder: 'Optional: share the correct name, country, language, tags, or website...',
    githubLabel: 'report:incorrect-metadata',
  },
  permanently_closed: {
    label: 'Station permanently closed',
    description: 'Station has shut down and is no longer broadcasting.',
    detailsPlaceholder: 'Optional: share any reference or details about the closure...',
    githubLabel: 'report:permanently-closed',
  },
}

export const STATION_REPORT_LABEL = 'station-report'
export const MAX_REPORT_DETAILS_LENGTH = 500
export const STATION_REPORT_ID_TOKEN_PREFIX = 'antenna-station:'

export type ValidatedStationReportInput = {
  stationId: string
  reason: StationReportReason
  details?: string
}

type FormatStationReportBodyParams = {
  station: Pick<
    Station,
    'id' | 'name' | 'country' | 'countryCode' | 'streamUrl' | 'logoUrl' | 'homepageUrl'
  >
  reason: StationReportReason
  reportedAt: string
  siteUrl: string
  details?: string
}

function isStationReportReason(value: unknown): value is StationReportReason {
  return typeof value === 'string' && (STATION_REPORT_REASONS as readonly string[]).includes(value)
}

function sanitizeOptionalDetails(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined
  if (typeof value !== 'string') {
    throw new Error('Invalid report details')
  }

  const trimmed = stripControlChars(value, true).trim()
  if (trimmed === '') return undefined
  return trimmed.slice(0, MAX_REPORT_DETAILS_LENGTH)
}

export function validateStationReportInput(raw: unknown): ValidatedStationReportInput {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid station report input')
  }

  const input = raw as Record<string, unknown>

  if (!isValidStationId(input.stationId)) {
    throw new Error('Invalid stationId')
  }

  if (!isStationReportReason(input.reason)) {
    throw new Error('Invalid report reason')
  }

  const details = sanitizeOptionalDetails(input.details)

  return {
    stationId: input.stationId,
    reason: input.reason,
    ...(details !== undefined ? { details } : {}),
  }
}

export function formatStationReportIssueTitle(
  stationName: string,
  countryCode: string | null,
): string {
  const cleanName = sanitizeSingleLineText(stationName, 120)
  const suffix = countryCode?.trim() ? ` (${countryCode.trim().toUpperCase()})` : ''
  return `[Station Report] ${cleanName || 'Unknown station'}${suffix}`
}

export function formatStationReportIssueBody(params: FormatStationReportBodyParams): string {
  const { station, reason, reportedAt, siteUrl, details } = params
  const reasonMeta = STATION_REPORT_REASON_META[reason]
  const countryDisplay = [
    station.country ? sanitizeMarkdownCell(station.country, 100) : null,
    station.countryCode ? `(${sanitizeMarkdownCell(station.countryCode.toUpperCase(), 10)})` : null,
  ]
    .filter(Boolean)
    .join(' ')

  const normalizedSiteUrl = siteUrl.replace(/\/+$/, '')
  const stationPageUrl = `${normalizedSiteUrl}/stations/${encodeURIComponent(station.id)}`

  const lines: string[] = [
    '### Broken Station Report',
    '',
    '| Field | Value |',
    '| --- | --- |',
    `| Station | ${sanitizeMarkdownCell(station.name, 200)} |`,
    `| Station ID | \`${STATION_REPORT_ID_TOKEN_PREFIX}${station.id}\` |`,
    `| Country | ${countryDisplay || '—'} |`,
    `| Stream URL | ${sanitizeMarkdownCode(station.streamUrl)} |`,
    `| Logo URL | ${sanitizeMarkdownCode(station.logoUrl)} |`,
    `| Homepage | ${sanitizeMarkdownCode(station.homepageUrl)} |`,
    `| Station Page | ${stationPageUrl} |`,
    '',
    `**Reason:** ${reasonMeta.label}`,
    `**Reported At:** ${reportedAt}`,
  ]

  if (details) {
    lines.push('', '**Reporter Details:**', formatMarkdownBlockquote(details))
  }

  return lines.join('\n')
}

export function formatStationReportCommentBody(params: {
  reason: StationReportReason
  reportedAt: string
  details?: string
}): string {
  const { reason, reportedAt, details } = params
  const reasonMeta = STATION_REPORT_REASON_META[reason]

  const lines: string[] = [
    '### Additional Community Report',
    '',
    `**Reason:** ${reasonMeta.label}`,
    `**Reported At:** ${reportedAt}`,
  ]

  if (details) {
    lines.push('', '**Reporter Details:**', formatMarkdownBlockquote(details))
  }

  return lines.join('\n')
}
