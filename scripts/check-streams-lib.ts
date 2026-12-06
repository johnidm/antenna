import { parseArgs } from 'node:util'
import { and, inArray, isNull } from 'drizzle-orm'
import type { NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'
import { radioStation } from '../src/server/schema.server.ts'
import {
  createStyler,
  formatError,
  formatWarning,
  shouldUseColor,
  stripPnpmArgSeparator,
} from './cli-format.ts'

export { formatError, formatWarning, shouldUseColor }

export const DEFAULT_DB_PATH = 'src/server/data/stations.sqlite'
export const DEFAULT_CONCURRENCY = 50
export const MAX_CONCURRENCY = 500
export const DEFAULT_TIMEOUT_MS = 8000
export const DEFAULT_RETRIES = 1
export const DEFAULT_BATCH_SIZE = 100

const SQLITE_UPDATE_CHUNK_SIZE = 200
const USER_AGENT = 'AntennaStreamChecker/1.0'

export interface CliOptions {
  dbPath: string
  concurrency: number
  timeoutMs: number
  retries: number
  batchSize: number
  limit?: number
  country?: string
  dryRun: boolean
  noColor: boolean
  help: boolean
}

export type FailureReason = 'http_error' | 'timeout' | 'network_error' | 'invalid_url'

export type StreamCheckResult =
  | { ok: true; status: number }
  | { ok: false; reason: FailureReason; status?: number; error?: string }

export interface CheckStreamOptions {
  timeoutMs: number
  retries: number
  signal?: AbortSignal
  fetchImpl?: typeof fetch
}

export interface RunSummaryStats {
  totalQueued: number
  checked: number
  working: number
  failed: number
  softDeleted: number
  dryRun: boolean
  interrupted: boolean
  elapsedMs: number
  failuresByReason: Record<FailureReason, number>
}

export interface FormatOptions {
  color?: boolean
}

export interface StartBannerParams {
  total: number
  dbPath: string
  concurrency: number
  timeoutMs: number
  retries: number
  dryRun: boolean
}

export interface ProgressLineParams {
  checked: number
  total: number
  working: number
  failed: number
  softDeleted: number
  dryRun: boolean
}

export function getHelpText(options: FormatOptions = {}): string {
  const s = createStyler(Boolean(options.color))
  const flag = (text: string) => s('cyan', text)
  const dim = (text: string) => s('dim', text)

  return `${s(['bold', 'cyan'], 'Usage:')} pnpm streams:check -- [options]

Checks active radio station stream URLs in parallel and soft-deletes unreachable
or unsuccessful rows by setting deleted_at to an ISO-8601 UTC timestamp.

${s(['bold', 'cyan'], 'Options:')}
  ${flag('--db <path>')}          SQLite database path ${dim(`(default: STATIONS_DB_PATH or ${DEFAULT_DB_PATH})`)}
  ${flag('--concurrency <n>')}    Max concurrent HTTP requests ${dim(`(default: ${DEFAULT_CONCURRENCY}, max: ${MAX_CONCURRENCY})`)}
  ${flag('--timeout <ms>')}       Per-request timeout in ms ${dim(`(default: ${DEFAULT_TIMEOUT_MS})`)}
  ${flag('--retries <n>')}        Retries on transient timeout/network errors ${dim(`(default: ${DEFAULT_RETRIES})`)}
  ${flag('--batch-size <n>')}     Number of failed station IDs per DB update flush ${dim(`(default: ${DEFAULT_BATCH_SIZE})`)}
  ${flag('--limit <n>')}          Maximum number of active stations to check
  ${flag('--country <name>')}     Only check stations matching exact country name
  ${flag('--dry-run')}            Check URLs and report results without modifying the database
  ${flag('--no-color')}           Disable ANSI color output
  ${flag('-h, --help')}           Show this help message
`
}

function parseIntegerOption(
  name: string,
  raw: string | undefined,
  fallback: number,
  bounds: { min: number; max?: number },
): number {
  if (raw === undefined) return fallback
  const trimmed = raw.trim()
  if (!/^\d+$/.test(trimmed)) {
    throw new Error(`Invalid --${name} value "${raw}": expected an integer`)
  }
  const parsed = Number.parseInt(trimmed, 10)
  if (parsed < bounds.min || (bounds.max !== undefined && parsed > bounds.max)) {
    const range = bounds.max !== undefined ? `${bounds.min}..${bounds.max}` : `>= ${bounds.min}`
    throw new Error(`Invalid --${name} value ${parsed}: expected ${range}`)
  }
  return parsed
}

export function parseCliArgs(
  argv: string[],
  env: Record<string, string | undefined> = process.env,
): CliOptions {
  const { values } = parseArgs({
    args: stripPnpmArgSeparator(argv),
    strict: true,
    allowPositionals: false,
    options: {
      db: { type: 'string' },
      concurrency: { type: 'string' },
      timeout: { type: 'string' },
      retries: { type: 'string' },
      'batch-size': { type: 'string' },
      limit: { type: 'string' },
      country: { type: 'string' },
      'dry-run': { type: 'boolean', default: false },
      'no-color': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  })

  const dbPath = values.db?.trim() || env.STATIONS_DB_PATH?.trim() || DEFAULT_DB_PATH
  const concurrency = parseIntegerOption('concurrency', values.concurrency, DEFAULT_CONCURRENCY, {
    min: 1,
    max: MAX_CONCURRENCY,
  })
  const timeoutMs = parseIntegerOption('timeout', values.timeout, DEFAULT_TIMEOUT_MS, {
    min: 100,
  })
  const retries = parseIntegerOption('retries', values.retries, DEFAULT_RETRIES, {
    min: 0,
    max: 10,
  })
  const batchSize = parseIntegerOption('batch-size', values['batch-size'], DEFAULT_BATCH_SIZE, {
    min: 1,
    max: 5000,
  })
  const limit =
    values.limit !== undefined
      ? parseIntegerOption('limit', values.limit, 1, { min: 1 })
      : undefined
  const country = values.country?.trim() || undefined

  return {
    dbPath,
    concurrency,
    timeoutMs,
    retries,
    batchSize,
    limit,
    country,
    dryRun: values['dry-run'],
    noColor: values['no-color'],
    help: values.help,
  }
}

function isHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const cause = error.cause instanceof Error ? `: ${error.cause.message}` : ''
    return `${error.message}${cause}`
  }
  return String(error)
}

export async function checkStreamUrl(
  url: string,
  options: CheckStreamOptions,
): Promise<StreamCheckResult> {
  if (!isHttpUrl(url)) {
    return { ok: false, reason: 'invalid_url', error: 'Not a valid http/https URL' }
  }

  const fetchImpl = options.fetchImpl ?? globalThis.fetch
  const maxAttempts = options.retries + 1
  let lastResult: StreamCheckResult = { ok: false, reason: 'network_error' }

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    if (options.signal?.aborted) {
      throw new DOMException('Stream check aborted', 'AbortError')
    }

    const timeoutController = new AbortController()
    const timer = setTimeout(() => {
      timeoutController.abort(new DOMException('Request timed out', 'TimeoutError'))
    }, options.timeoutMs)

    const requestSignal = options.signal
      ? AbortSignal.any([timeoutController.signal, options.signal])
      : timeoutController.signal

    try {
      const response = await fetchImpl(url, {
        method: 'GET',
        redirect: 'follow',
        signal: requestSignal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: '*/*',
        },
      })

      try {
        await response.body?.cancel()
      } catch {
        // Ignore stream cancellation errors after headers were already read
      }

      if (response.ok) {
        return { ok: true, status: response.status }
      }

      lastResult = {
        ok: false,
        reason: 'http_error',
        status: response.status,
      }

      // Retry only 5xx server errors; 4xx responses are deterministic
      if (response.status < 500) {
        return lastResult
      }
    } catch (error) {
      if (options.signal?.aborted) {
        throw error
      }

      if (timeoutController.signal.aborted) {
        lastResult = {
          ok: false,
          reason: 'timeout',
          error: `Timed out after ${options.timeoutMs}ms`,
        }
      } else {
        lastResult = {
          ok: false,
          reason: 'network_error',
          error: getErrorMessage(error),
        }
      }
    } finally {
      clearTimeout(timer)
    }
  }

  return lastResult
}

export async function runWithConcurrency<T>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
  signal?: AbortSignal,
): Promise<void> {
  if (items.length === 0) return

  const workerCount = Math.max(1, Math.min(concurrency, items.length))
  let nextIndex = 0

  async function runWorker(): Promise<void> {
    while (!signal?.aborted) {
      const currentIndex = nextIndex
      if (currentIndex >= items.length) return
      nextIndex += 1

      const item = items[currentIndex]
      if (item === undefined) return
      await worker(item, currentIndex)
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()))
}

export async function softDeleteStations(
  db: NodeSQLiteDatabase,
  ids: readonly string[],
  deletedAt: string,
): Promise<number> {
  if (ids.length === 0) return 0

  let updated = 0
  for (let i = 0; i < ids.length; i += SQLITE_UPDATE_CHUNK_SIZE) {
    const chunk = ids.slice(i, i + SQLITE_UPDATE_CHUNK_SIZE)
    const result = await db
      .update(radioStation)
      .set({ deletedAt })
      .where(and(inArray(radioStation.id, chunk), isNull(radioStation.deletedAt)))
    updated += Number(result.changes)
  }

  return updated
}

export function createEmptyFailureCounts(): Record<FailureReason, number> {
  return {
    http_error: 0,
    timeout: 0,
    network_error: 0,
    invalid_url: 0,
  }
}

export function formatStartBanner(params: StartBannerParams, options: FormatOptions = {}): string {
  const s = createStyler(Boolean(options.color))
  const details = `concurrency=${params.concurrency}, timeout=${params.timeoutMs}ms, retries=${params.retries}`
  const dryRunBadge = params.dryRun ? `, ${s(['bold', 'yellow'], 'dry-run')}` : ''

  return (
    `${s(['bold', 'cyan'], 'Checking')} ${s('bold', String(params.total))} station stream(s) ` +
    `${s('dim', 'from')} ${s('cyan', params.dbPath)} ` +
    `${s('dim', `(${details}`)}${dryRunBadge}${s('dim', ')')}`
  )
}

export function formatProgressLine(
  params: ProgressLineParams,
  options: FormatOptions = {},
): string {
  const s = createStyler(Boolean(options.color))
  const pct = params.total > 0 ? ((params.checked / params.total) * 100).toFixed(1) : '100.0'
  const deletedPart = params.dryRun ? '' : `, ${s('yellow', `soft-deleted: ${params.softDeleted}`)}`

  return (
    `${s('dim', 'Progress:')} ${s('bold', `${params.checked}/${params.total}`)} ` +
    `${s('dim', `(${pct}%)`)} — ${s('green', `ok: ${params.working}`)}, ` +
    `${s(params.failed > 0 ? 'red' : 'dim', `failed: ${params.failed}`)}${deletedPart}`
  )
}

export function formatSummaryReport(stats: RunSummaryStats, options: FormatOptions = {}): string {
  const s = createStyler(Boolean(options.color))
  const seconds = Math.max(stats.elapsedMs / 1000, 0.001)
  const rate = (stats.checked / seconds).toFixed(1)
  const modeNote = stats.dryRun ? ` ${s('yellow', '(dry-run: no DB writes)')}` : ''
  const interruptNote = stats.interrupted ? ` ${s(['bold', 'yellow'], '[interrupted]')}` : ''
  const heading = s(
    stats.interrupted ? ['bold', 'yellow'] : ['bold', 'green'],
    'Stream check complete',
  )
  const reasonCount = (n: number) => s(n > 0 ? 'red' : 'dim', String(n))

  return [
    '',
    `${heading}${interruptNote}${modeNote}`,
    `  ${s('dim', 'Queued:')}       ${stats.totalQueued}`,
    `  ${s('dim', 'Checked:')}      ${s('bold', String(stats.checked))}`,
    `  ${s('dim', 'Working:')}      ${s(['bold', 'green'], String(stats.working))}`,
    `  ${s('dim', 'Failed:')}       ${s(stats.failed > 0 ? ['bold', 'red'] : 'dim', String(stats.failed))}`,
    `    ${s('dim', '- HTTP err:')} ${reasonCount(stats.failuresByReason.http_error)}`,
    `    ${s('dim', '- Timeout:')}  ${reasonCount(stats.failuresByReason.timeout)}`,
    `    ${s('dim', '- Network:')}  ${reasonCount(stats.failuresByReason.network_error)}`,
    `    ${s('dim', '- Invalid:')}  ${reasonCount(stats.failuresByReason.invalid_url)}`,
    `  ${s('dim', 'Soft-deleted:')} ${s(stats.softDeleted > 0 ? ['bold', 'yellow'] : 'dim', String(stats.softDeleted))}`,
    `  ${s('dim', 'Duration:')}     ${s('cyan', `${seconds.toFixed(2)}s`)} ${s('dim', `(${rate} stations/sec)`)}`,
  ].join('\n')
}
