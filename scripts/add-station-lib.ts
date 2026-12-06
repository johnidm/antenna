import { getRandomValues } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { parseArgs } from 'node:util'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-sqlite'
import { radioStation } from '../src/server/schema.server.ts'
import { DEFAULT_DB_PATH } from './check-streams-lib.ts'
import {
  createStyler,
  type FormatOptions,
  formatError,
  formatWarning,
  shouldUseColor,
  stripPnpmArgSeparator,
} from './cli-format.ts'

export { formatError, formatWarning, shouldUseColor }

export interface AddStationCliOptions {
  dbPath: string
  name?: string
  streamUrl?: string
  country?: string
  countryCode?: string
  language?: string
  homepageUrl?: string
  logoUrl?: string
  tags?: string
  noColor: boolean
  help: boolean
}

export interface NewStationDraft {
  id: string
  name: string
  country: string | null
  countryCode: string | null
  language: string | null
  streamUrl: string
  homepageUrl: string | null
  logoUrl: string | null
  tags: string[]
}

export type { FormatOptions }

/**
 * Generates an RFC 9562 UUIDv7 string (48-bit Unix ms timestamp + random bits),
 * matching the existing station ID format in stations.sqlite.
 */
export function generateUuidV7(timestampMs = Date.now()): string {
  const bytes = new Uint8Array(16)
  getRandomValues(bytes)

  const ts = BigInt(timestampMs)
  bytes[0] = Number((ts >> 40n) & 0xffn)
  bytes[1] = Number((ts >> 32n) & 0xffn)
  bytes[2] = Number((ts >> 24n) & 0xffn)
  bytes[3] = Number((ts >> 16n) & 0xffn)
  bytes[4] = Number((ts >> 8n) & 0xffn)
  bytes[5] = Number(ts & 0xffn)

  // Version 7 (0111)
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70
  // RFC 4122/9562 variant (10xx)
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export function getAddStationHelpText(options: FormatOptions = {}): string {
  const s = createStyler(Boolean(options.color))
  const flag = (text: string) => s('cyan', text)
  const dim = (text: string) => s('dim', text)

  return `${s(['bold', 'cyan'], 'Usage:')} pnpm stations:add -- [options]

Interactively creates a new radio station in the SQLite catalog, displays a
preview of the data, and asks for confirmation before saving. Any field passed
via CLI flag skips its interactive prompt.

${s(['bold', 'cyan'], 'Options:')}
  ${flag('--db <path>')}            SQLite database path ${dim(`(default: STATIONS_DB_PATH or ${DEFAULT_DB_PATH})`)}
  ${flag('--name <name>')}          Station name (required)
  ${flag('--stream-url <url>')}     Stream URL, http/https (required, must be unique)
  ${flag('--country <name>')}       Country name (optional, e.g. Brazil)
  ${flag('--country-code <code>')}  2-letter ISO country code (optional, e.g. BR)
  ${flag('--language <lang>')}      Language name (optional, e.g. portuguese)
  ${flag('--homepage-url <url>')}   Homepage URL, http/https (optional)
  ${flag('--logo-url <url>')}       Logo image URL, http/https (optional)
  ${flag('--tags <list>')}          Comma-separated tags (optional, e.g. "jazz, rock")
  ${flag('--no-color')}             Disable ANSI color output
  ${flag('-h, --help')}             Show this help message
`
}

export function parseAddStationArgs(
  argv: string[],
  env: Record<string, string | undefined> = process.env,
): AddStationCliOptions {
  const { values } = parseArgs({
    args: stripPnpmArgSeparator(argv),
    strict: true,
    allowPositionals: false,
    options: {
      db: { type: 'string' },
      name: { type: 'string' },
      'stream-url': { type: 'string' },
      country: { type: 'string' },
      'country-code': { type: 'string' },
      language: { type: 'string' },
      'homepage-url': { type: 'string' },
      'logo-url': { type: 'string' },
      tags: { type: 'string' },
      'no-color': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  })

  return {
    dbPath: values.db?.trim() || env.STATIONS_DB_PATH?.trim() || DEFAULT_DB_PATH,
    name: values.name,
    streamUrl: values['stream-url'],
    country: values.country,
    countryCode: values['country-code'],
    language: values.language,
    homepageUrl: values['homepage-url'],
    logoUrl: values['logo-url'],
    tags: values.tags,
    noColor: values['no-color'],
    help: values.help,
  }
}

export function validateStationName(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    throw new Error('Station name is required.')
  }
  if (trimmed.length > 200) {
    throw new Error('Station name must be 200 characters or fewer.')
  }
  return trimmed
}

export function validateHttpUrl(raw: string, options: { required: true }): string
export function validateHttpUrl(raw: string, options: { required: false }): string | null
export function validateHttpUrl(raw: string, options: { required: boolean }): string | null {
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    if (options.required) {
      throw new Error('URL is required.')
    }
    return null
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`Invalid URL "${trimmed}". Expected a full http:// or https:// URL.`)
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol "${parsed.protocol}". Use http:// or https://.`)
  }

  return trimmed
}

export function normalizeOptionalText(raw: string): string | null {
  const trimmed = raw.trim()
  return trimmed.length > 0 ? trimmed : null
}

export function normalizeCountryCode(raw: string): string | null {
  const trimmed = raw.trim().toUpperCase()
  if (trimmed.length === 0) return null
  if (!/^[A-Z]{2}$/.test(trimmed)) {
    throw new Error('Country code must be 2 letters (e.g. BR, US) or left blank.')
  }
  return trimmed
}

export function normalizeLanguage(raw: string): string | null {
  const trimmed = raw.trim().toLowerCase()
  return trimmed.length > 0 ? trimmed : null
}

export function parseTagsInput(raw: string): string[] {
  const parts = raw
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
  return [...new Set(parts)]
}

export function isConfirmedAnswer(answer: string): boolean {
  const normalized = answer.trim().toLowerCase()
  return normalized === 'y' || normalized === 'yes'
}

export function formatStationPreview(
  draft: NewStationDraft,
  dbPath: string,
  options: FormatOptions = {},
): string {
  const s = createStyler(Boolean(options.color))
  const label = (text: string) => s('dim', text)
  const optional = (value: string | null) => (value ? value : s('dim', '(none)'))
  const tagsDisplay = draft.tags.length > 0 ? s('cyan', draft.tags.join(', ')) : s('dim', '(none)')

  return [
    '',
    s(['bold', 'cyan'], 'Review new station'),
    `  ${label('Target DB:')}    ${s('dim', dbPath)}`,
    `  ${label('ID:')}           ${s('dim', draft.id)}`,
    `  ${label('Name:')}         ${s('bold', draft.name)}`,
    `  ${label('Stream URL:')}   ${s('green', draft.streamUrl)}`,
    `  ${label('Country:')}      ${optional(draft.country)}`,
    `  ${label('Country code:')} ${optional(draft.countryCode)}`,
    `  ${label('Language:')}     ${optional(draft.language)}`,
    `  ${label('Homepage URL:')} ${optional(draft.homepageUrl)}`,
    `  ${label('Logo URL:')}     ${optional(draft.logoUrl)}`,
    `  ${label('Tags:')}         ${tagsDisplay}`,
    '',
  ].join('\n')
}

export function formatSavedSuccess(draft: NewStationDraft, options: FormatOptions = {}): string {
  const s = createStyler(Boolean(options.color))
  return [
    s(['bold', 'green'], 'Station saved successfully.'),
    `  ${s('dim', 'ID:')}      ${s('bold', draft.id)}`,
    `  ${s('dim', 'Profile:')} ${s('cyan', `/stations/${draft.id}`)}`,
  ].join('\n')
}

export async function insertNewStation(
  sqlite: DatabaseSync,
  draft: NewStationDraft,
): Promise<{ id: string }> {
  const db = drizzle({ client: sqlite })

  const [existing] = await db
    .select({ id: radioStation.id, name: radioStation.name })
    .from(radioStation)
    .where(eq(radioStation.streamUrl, draft.streamUrl))
    .limit(1)

  if (existing) {
    throw new Error(
      `A station with this stream URL already exists: "${existing.name}" (${existing.id}).`,
    )
  }

  await db.insert(radioStation).values({
    id: draft.id,
    name: draft.name,
    nameLower: draft.name.toLowerCase(),
    country: draft.country,
    countryCode: draft.countryCode,
    language: draft.language,
    streamUrl: draft.streamUrl,
    homepageUrl: draft.homepageUrl,
    logoUrl: draft.logoUrl,
    tags: JSON.stringify(draft.tags),
    deletedAt: null,
  })

  return { id: draft.id }
}
