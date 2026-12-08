import { existsSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { drizzle, type NodeSQLiteDatabase } from 'drizzle-orm/node-sqlite'

export type DrizzleDb = NodeSQLiteDatabase & { $client: DatabaseSync }

interface SqliteHandle {
  sqlite: DatabaseSync
  db: DrizzleDb
}

const globalForDb = globalThis as unknown as {
  __antennaSqliteHandle?: SqliteHandle
}

let cachedHandle: SqliteHandle | undefined
let testHandle: SqliteHandle | null = null

function createDrizzleHandle(sqlite: DatabaseSync): SqliteHandle {
  sqlite.function('unicode_lower', { deterministic: true }, (value) =>
    typeof value === 'string' ? value.toLowerCase() : value,
  )
  return {
    sqlite,
    db: drizzle({ client: sqlite }),
  }
}

function getCandidatePaths(): string[] {
  const candidates: string[] = []

  try {
    const moduleDir = path.dirname(fileURLToPath(import.meta.url))
    candidates.push(
      path.resolve(moduleDir, 'data/stations.sqlite'),
      path.resolve(moduleDir, '../data/stations.sqlite'),
      path.resolve(moduleDir, '../../data/stations.sqlite'),
    )
  } catch {
    // Fallback to process.cwd() candidates if import.meta.url is not a file URL
  }

  const cwd = process.cwd()
  candidates.push(
    path.resolve(cwd, 'src/server/data/stations.sqlite'),
    path.resolve(cwd, '.output/server/data/stations.sqlite'),
    path.resolve(cwd, '.netlify/v1/functions/server/data/stations.sqlite'),
  )

  return [...new Set(candidates)]
}

export function resolveDbPath(): string {
  const override = process.env.STATIONS_DB_PATH?.trim()
  if (override) {
    const resolved = path.resolve(override)
    if (!existsSync(resolved)) {
      throw new Error(`Configured STATIONS_DB_PATH does not exist: ${resolved}`)
    }
    return resolved
  }

  for (const candidate of getCandidatePaths()) {
    if (existsSync(candidate)) {
      return candidate
    }
  }

  throw new Error('Station catalog database file (stations.sqlite) not found')
}

function openReadOnlyHandle(): SqliteHandle {
  const dbPath = resolveDbPath()
  const sqlite = new DatabaseSync(dbPath, { readOnly: true })
  return createDrizzleHandle(sqlite)
}

export function getDb(): DrizzleDb {
  if (testHandle !== null) {
    return testHandle.db
  }

  if (process.env.NODE_ENV !== 'production') {
    if (!globalForDb.__antennaSqliteHandle) {
      globalForDb.__antennaSqliteHandle = openReadOnlyHandle()
    }
    return globalForDb.__antennaSqliteHandle.db
  }

  if (!cachedHandle) {
    cachedHandle = openReadOnlyHandle()
  }
  return cachedHandle.db
}

export function setDbForTesting(db: DatabaseSync | null): void {
  testHandle = db ? createDrizzleHandle(db) : null
}

export function closeDb(): void {
  if (testHandle) {
    testHandle.sqlite.close()
    testHandle = null
  }
  if (cachedHandle) {
    cachedHandle.sqlite.close()
    cachedHandle = undefined
  }
  if (globalForDb.__antennaSqliteHandle) {
    globalForDb.__antennaSqliteHandle.sqlite.close()
    globalForDb.__antennaSqliteHandle = undefined
  }
}
