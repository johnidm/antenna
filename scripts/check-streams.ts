import { existsSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { and, eq, isNotNull, isNull, type SQL } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-sqlite'
import { radioStation } from '../src/server/schema.server.ts'
import {
  checkStreamUrl,
  createEmptyFailureCounts,
  formatProgressLine,
  formatStartBanner,
  formatSummaryReport,
  getHelpText,
  parseCliArgs,
  runWithConcurrency,
  softDeleteStations,
} from './check-streams-lib.ts'
import { formatError, formatWarning, openWritableSqlite, shouldUseColor } from './cli-format.ts'

const PROGRESS_INTERVAL_MS = 2000

async function main(): Promise<void> {
  const options = parseCliArgs(process.argv.slice(2))
  const useColor = shouldUseColor(Boolean(process.stdout.isTTY), process.env, options.noColor)

  if (options.help) {
    console.log(getHelpText({ color: useColor }))
    return
  }

  const resolvedDbPath = path.resolve(options.dbPath)
  if (!existsSync(resolvedDbPath)) {
    throw new Error(`Database file does not exist: ${resolvedDbPath}`)
  }

  const sqlite = options.dryRun
    ? new DatabaseSync(resolvedDbPath, { readOnly: true })
    : openWritableSqlite(resolvedDbPath)

  const db = drizzle({ client: sqlite })
  const abortController = new AbortController()
  let interrupted = false

  const onSigint = () => {
    if (interrupted) return
    interrupted = true
    console.log(
      `\n${formatWarning('Received SIGINT — cancelling in-flight checks and flushing progress...', { color: useColor })}`,
    )
    abortController.abort(new DOMException('Interrupted by user', 'AbortError'))
  }
  process.on('SIGINT', onSigint)

  try {
    const conditions: SQL[] = [isNull(radioStation.deletedAt), isNotNull(radioStation.streamUrl)]
    if (options.country !== undefined) {
      conditions.push(eq(radioStation.country, options.country))
    }

    const baseQuery = db
      .select({
        id: radioStation.id,
        name: radioStation.name,
        streamUrl: radioStation.streamUrl,
      })
      .from(radioStation)
      .where(and(...conditions))

    const stations =
      options.limit !== undefined ? await baseQuery.limit(options.limit) : await baseQuery

    console.log(
      formatStartBanner(
        {
          total: stations.length,
          dbPath: resolvedDbPath,
          concurrency: options.concurrency,
          timeoutMs: options.timeoutMs,
          retries: options.retries,
          dryRun: options.dryRun,
        },
        { color: useColor },
      ),
    )

    const startedAt = Date.now()
    const failuresByReason = createEmptyFailureCounts()
    const pendingDeleteIds: string[] = []

    let checked = 0
    let working = 0
    let failed = 0
    let softDeleted = 0
    let lastProgressAt = startedAt

    async function flushDeletes(): Promise<void> {
      if (options.dryRun || pendingDeleteIds.length === 0) return
      const batch = pendingDeleteIds.splice(0, pendingDeleteIds.length)
      const deletedAt = new Date().toISOString()
      softDeleted += await softDeleteStations(db, batch, deletedAt)
    }

    function maybeLogProgress(force = false): void {
      const now = Date.now()
      if (!force && checked % 100 !== 0 && now - lastProgressAt < PROGRESS_INTERVAL_MS) {
        return
      }
      lastProgressAt = now
      console.log(
        formatProgressLine(
          {
            checked,
            total: stations.length,
            working,
            failed,
            softDeleted,
            dryRun: options.dryRun,
          },
          { color: useColor },
        ),
      )
    }

    await runWithConcurrency(
      stations,
      options.concurrency,
      async (station) => {
        if (!station.streamUrl) return

        try {
          const result = await checkStreamUrl(station.streamUrl, {
            timeoutMs: options.timeoutMs,
            retries: options.retries,
            signal: abortController.signal,
          })

          checked += 1
          if (result.ok) {
            working += 1
          } else {
            failed += 1
            failuresByReason[result.reason] += 1
            if (!options.dryRun) {
              pendingDeleteIds.push(station.id)
              if (pendingDeleteIds.length >= options.batchSize) {
                await flushDeletes()
              }
            }
          }

          maybeLogProgress()
        } catch (error) {
          if (abortController.signal.aborted) {
            return
          }
          throw error
        }
      },
      abortController.signal,
    )

    await flushDeletes()
    if (stations.length > 0) {
      maybeLogProgress(true)
    }

    console.log(
      formatSummaryReport(
        {
          totalQueued: stations.length,
          checked,
          working,
          failed,
          softDeleted,
          dryRun: options.dryRun,
          interrupted,
          elapsedMs: Date.now() - startedAt,
          failuresByReason,
        },
        { color: useColor },
      ),
    )
  } finally {
    process.off('SIGINT', onSigint)
    sqlite.close()
  }
}

main().catch((error) => {
  const noColorFlag = process.argv.includes('--no-color')
  const useStderrColor = shouldUseColor(Boolean(process.stderr.isTTY), process.env, noColorFlag)
  const message = error instanceof Error ? error.message : String(error)
  console.error(formatError(`Error: ${message}`, { color: useStderrColor }))
  process.exitCode = 1
})
