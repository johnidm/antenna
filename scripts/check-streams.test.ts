import { DatabaseSync } from 'node:sqlite'
import { drizzle } from 'drizzle-orm/node-sqlite'
import { describe, expect, it, vi } from 'vitest'
import { radioStation } from '../src/server/schema.server.ts'
import {
  checkStreamUrl,
  createEmptyFailureCounts,
  DEFAULT_BATCH_SIZE,
  DEFAULT_CONCURRENCY,
  DEFAULT_DB_PATH,
  DEFAULT_RETRIES,
  DEFAULT_TIMEOUT_MS,
  formatProgressLine,
  formatSummaryReport,
  parseCliArgs,
  runWithConcurrency,
  shouldUseColor,
  softDeleteStations,
} from './check-streams-lib.ts'

function createInMemoryStationsDb(): { sqlite: DatabaseSync; db: ReturnType<typeof drizzle> } {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(`
    CREATE TABLE radio_station (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_lower TEXT NOT NULL,
      country TEXT,
      country_code TEXT,
      language TEXT,
      stream_url TEXT UNIQUE,
      homepage_url TEXT,
      logo_url TEXT,
      tags TEXT NOT NULL DEFAULT '[]',
      deleted_at DATETIME
    );
  `)
  return { sqlite, db: drizzle({ client: sqlite }) }
}

describe('check-streams CLI library', () => {
  describe('parseCliArgs', () => {
    it('returns sensible defaults and respects STATIONS_DB_PATH', () => {
      expect(parseCliArgs([], {})).toEqual({
        dbPath: DEFAULT_DB_PATH,
        concurrency: DEFAULT_CONCURRENCY,
        timeoutMs: DEFAULT_TIMEOUT_MS,
        retries: DEFAULT_RETRIES,
        batchSize: DEFAULT_BATCH_SIZE,
        limit: undefined,
        country: undefined,
        dryRun: false,
        noColor: false,
        help: false,
      })

      expect(parseCliArgs([], { STATIONS_DB_PATH: '/tmp/custom.sqlite' }).dbPath).toBe(
        '/tmp/custom.sqlite',
      )

      // pnpm 10 passes a leading `--` separator into argv
      expect(parseCliArgs(['--', '--dry-run', '--limit', '10'], {})).toMatchObject({
        dryRun: true,
        limit: 10,
      })
    })

    it('parses all explicit flags and validates numeric bounds', () => {
      const parsed = parseCliArgs([
        '--db',
        '/tmp/copy.sqlite',
        '--concurrency',
        '25',
        '--timeout',
        '3000',
        '--retries',
        '2',
        '--batch-size',
        '50',
        '--limit',
        '100',
        '--country',
        'Brazil',
        '--dry-run',
        '--no-color',
      ])

      expect(parsed).toEqual({
        dbPath: '/tmp/copy.sqlite',
        concurrency: 25,
        timeoutMs: 3000,
        retries: 2,
        batchSize: 50,
        limit: 100,
        country: 'Brazil',
        dryRun: true,
        noColor: true,
        help: false,
      })

      expect(() => parseCliArgs(['--concurrency', '0'])).toThrow(/Invalid --concurrency/)
      expect(() => parseCliArgs(['--concurrency', '999'])).toThrow(/Invalid --concurrency/)
      expect(() => parseCliArgs(['--timeout', '50'])).toThrow(/Invalid --timeout/)
      expect(() => parseCliArgs(['--limit', 'abc'])).toThrow(/Invalid --limit/)
    })
  })

  describe('checkStreamUrl', () => {
    it('returns ok and cancels response body for 2xx responses', async () => {
      const cancel = vi.fn().mockResolvedValue(undefined)
      const fetchImpl = vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        body: { cancel },
      } as unknown as Response)

      const result = await checkStreamUrl('https://stream.example.com/live', {
        timeoutMs: 2000,
        retries: 1,
        fetchImpl,
      })

      expect(result).toEqual({ ok: true, status: 200 })
      expect(cancel).toHaveBeenCalledTimes(1)
      expect(fetchImpl).toHaveBeenCalledTimes(1)
    })

    it('returns http_error without retrying deterministic 4xx responses', async () => {
      const cancel = vi.fn().mockResolvedValue(undefined)
      const fetchImpl = vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        body: { cancel },
      } as unknown as Response)

      const result = await checkStreamUrl('https://stream.example.com/missing', {
        timeoutMs: 2000,
        retries: 2,
        fetchImpl,
      })

      expect(result).toEqual({ ok: false, reason: 'http_error', status: 404 })
      expect(cancel).toHaveBeenCalledTimes(1)
      expect(fetchImpl).toHaveBeenCalledTimes(1)
    })

    it('retries transient network errors and succeeds if a retry returns 200', async () => {
      const cancel = vi.fn().mockResolvedValue(undefined)
      const fetchImpl = vi
        .fn()
        .mockRejectedValueOnce(new TypeError('fetch failed'))
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          body: { cancel },
        } as unknown as Response)

      const result = await checkStreamUrl('https://stream.example.com/flaky', {
        timeoutMs: 2000,
        retries: 1,
        fetchImpl,
      })

      expect(result).toEqual({ ok: true, status: 200 })
      expect(fetchImpl).toHaveBeenCalledTimes(2)
    })

    it('reports timeout when a request exceeds timeoutMs', async () => {
      const fetchImpl = vi.fn((_input: string | URL | Request, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'))
          })
        })
      }) as unknown as typeof fetch

      const result = await checkStreamUrl('https://stream.example.com/slow', {
        timeoutMs: 30,
        retries: 1,
        fetchImpl,
      })

      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.reason).toBe('timeout')
      }
      expect(fetchImpl).toHaveBeenCalledTimes(2)
    })

    it('rejects non-HTTP URLs immediately without calling fetch', async () => {
      const fetchImpl = vi.fn()
      const result = await checkStreamUrl('ftp://stream.example.com/radio', {
        timeoutMs: 2000,
        retries: 1,
        fetchImpl,
      })

      expect(result).toMatchObject({ ok: false, reason: 'invalid_url' })
      expect(fetchImpl).not.toHaveBeenCalled()
    })

    it('rethrows AbortError when caller signal aborts so interrupted checks are not marked dead', async () => {
      const callerAbort = new AbortController()
      const fetchImpl = vi.fn((_input: string | URL | Request, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('Interrupted', 'AbortError'))
          })
        })
      }) as unknown as typeof fetch

      const promise = checkStreamUrl('https://stream.example.com/live', {
        timeoutMs: 5000,
        retries: 1,
        signal: callerAbort.signal,
        fetchImpl,
      })

      callerAbort.abort()
      await expect(promise).rejects.toThrow(/Interrupted/)
    })
  })

  describe('runWithConcurrency', () => {
    it('bounds in-flight workers and processes every item', async () => {
      const items = Array.from({ length: 12 }, (_, idx) => idx)
      let inFlight = 0
      let maxInFlight = 0
      const visited: number[] = []

      await runWithConcurrency(items, 3, async (item) => {
        inFlight += 1
        maxInFlight = Math.max(maxInFlight, inFlight)
        await new Promise((resolve) => setTimeout(resolve, 5))
        visited.push(item)
        inFlight -= 1
      })

      expect(maxInFlight).toBeLessThanOrEqual(3)
      expect(visited.sort((a, b) => a - b)).toEqual(items)
    })

    it('stops dispatching new work when AbortSignal fires', async () => {
      const items = Array.from({ length: 20 }, (_, idx) => idx)
      const controller = new AbortController()
      const visited: number[] = []

      await runWithConcurrency(
        items,
        2,
        async (item) => {
          visited.push(item)
          if (visited.length >= 3) {
            controller.abort()
          }
          await new Promise((resolve) => setTimeout(resolve, 5))
        },
        controller.signal,
      )

      expect(visited.length).toBeLessThan(items.length)
    })
  })

  describe('softDeleteStations', () => {
    it('sets ISO-8601 deleted_at in chunks without overwriting already-deleted rows', async () => {
      const { sqlite, db } = createInMemoryStationsDb()
      try {
        const existingTimestamp = '2026-01-01T00:00:00.000Z'
        const rows = Array.from({ length: 210 }, (_, idx) => ({
          id: `st-${idx}`,
          name: `Station ${idx}`,
          nameLower: `station ${idx}`,
          country: 'Brazil',
          countryCode: 'BR',
          language: 'portuguese',
          streamUrl: `https://stream.example.com/${idx}`,
          homepageUrl: null,
          logoUrl: null,
          tags: '[]',
          deletedAt: idx === 0 ? existingTimestamp : null,
        }))

        await db.insert(radioStation).values(rows)

        const deletedAt = '2026-12-04T03:45:00.000Z'
        const targetIds = rows.slice(0, 205).map((r) => r.id)
        const changed = await softDeleteStations(db, targetIds, deletedAt)

        // st-0 was already deleted, so only 204 active rows should be updated
        expect(changed).toBe(204)

        const all = await db
          .select({ id: radioStation.id, deletedAt: radioStation.deletedAt })
          .from(radioStation)
        const byId = new Map(all.map((r) => [r.id, r.deletedAt]))

        expect(byId.get('st-0')).toBe(existingTimestamp)
        expect(byId.get('st-1')).toBe(deletedAt)
        expect(byId.get('st-204')).toBe(deletedAt)
        expect(byId.get('st-205')).toBeNull()
      } finally {
        sqlite.close()
      }
    })
  })

  describe('color output & formatters', () => {
    it('resolves color enablement with precedence: --no-color > NO_COLOR > FORCE_COLOR > isTTY', () => {
      expect(shouldUseColor(true, {}, false)).toBe(true)
      expect(shouldUseColor(false, {}, false)).toBe(false)
      expect(shouldUseColor(false, { FORCE_COLOR: '1' }, false)).toBe(true)
      expect(shouldUseColor(true, { FORCE_COLOR: '0' }, false)).toBe(false)
      expect(shouldUseColor(true, { NO_COLOR: '1', FORCE_COLOR: '1' }, false)).toBe(false)
      expect(shouldUseColor(true, { FORCE_COLOR: '1' }, true)).toBe(false)
    })

    it('renders plain and ANSI-colored summary and progress output', () => {
      const failures = createEmptyFailureCounts()
      failures.http_error = 2
      failures.timeout = 1

      const stats = {
        totalQueued: 10,
        checked: 10,
        working: 7,
        failed: 3,
        softDeleted: 0,
        dryRun: true,
        interrupted: false,
        elapsedMs: 2500,
        failuresByReason: failures,
      }

      const plainReport = formatSummaryReport(stats, { color: false })
      expect(plainReport).not.toContain('\x1b[')
      expect(plainReport).toContain('dry-run: no DB writes')
      expect(plainReport).toContain('Working:      7')
      expect(plainReport).toContain('Failed:       3')
      expect(plainReport).toContain('HTTP err: 2')
      expect(plainReport).toContain('Timeout:  1')

      const coloredReport = formatSummaryReport(stats, { color: true })
      expect(coloredReport).toContain('\x1b[')
      expect(coloredReport).toContain('Stream check complete')

      const plainProgress = formatProgressLine(
        { checked: 5, total: 10, working: 4, failed: 1, softDeleted: 0, dryRun: true },
        { color: false },
      )
      expect(plainProgress).not.toContain('\x1b[')
      expect(plainProgress).toContain('5/10 (50.0%)')

      const coloredProgress = formatProgressLine(
        { checked: 5, total: 10, working: 4, failed: 1, softDeleted: 1, dryRun: false },
        { color: true },
      )
      expect(coloredProgress).toContain('\x1b[')
      expect(coloredProgress).toContain('soft-deleted: 1')
    })
  })
})
