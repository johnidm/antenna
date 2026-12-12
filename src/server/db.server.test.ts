import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { count, eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/node-sqlite'
import { afterEach, describe, expect, it } from 'vitest'
import { closeDb, getDb, resolveDbPath, setDbForTesting } from '@/server/db.server'
import { radioStation } from '@/server/schema.server'

const tempDirs: string[] = []
const originalDbPath = process.env.STATIONS_DB_PATH

function initMinimalRadioStationTable(sqlite: DatabaseSync): void {
  sqlite.exec(`
    CREATE TABLE radio_station (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      slug TEXT NOT NULL,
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
}

async function createTempSqliteFile(): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'antenna-db-test-'))
  tempDirs.push(dir)
  const filePath = path.join(dir, 'custom.sqlite')

  const sqlite = new DatabaseSync(filePath)
  initMinimalRadioStationTable(sqlite)
  await drizzle({ client: sqlite })
    .insert(radioStation)
    .values({
      id: 'st-custom-1',
      name: 'Custom Radio',
      slug: 'custom-radio',
      country: 'Brazil',
      countryCode: 'BR',
      language: 'portuguese',
      streamUrl: 'https://stream.example.com/custom-1',
      homepageUrl: null,
      logoUrl: null,
      tags: JSON.stringify(['jazz']),
      deletedAt: null,
    })
  sqlite.close()
  return filePath
}

afterEach(async () => {
  closeDb()
  if (originalDbPath === undefined) {
    delete process.env.STATIONS_DB_PATH
  } else {
    process.env.STATIONS_DB_PATH = originalDbPath
  }
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()
    if (dir) await rm(dir, { recursive: true, force: true })
  }
})

describe('server db (Drizzle + node:sqlite)', () => {
  it('opens the bundled default stations.sqlite in read-only mode', async () => {
    delete process.env.STATIONS_DB_PATH
    const db = getDb()

    const [row] = await db.select({ count: count() }).from(radioStation)
    expect(row?.count ?? 0).toBeGreaterThan(0)

    // Attempting to write MUST fail because the DB is opened read-only
    await expect(
      db.delete(radioStation).where(eq(radioStation.id, 'nonexistent')),
    ).rejects.toMatchObject({
      cause: expect.objectContaining({
        message: expect.stringMatching(/readonly/i),
      }),
    })
  })

  it('loads from STATIONS_DB_PATH when configured', async () => {
    const customPath = await createTempSqliteFile()
    process.env.STATIONS_DB_PATH = customPath

    expect(resolveDbPath()).toBe(customPath)
    const db = getDb()
    const [row] = await db
      .select({ id: radioStation.id, name: radioStation.name })
      .from(radioStation)
    expect(row).toMatchObject({ id: 'st-custom-1', name: 'Custom Radio' })
  })

  it('throws when STATIONS_DB_PATH points to a missing file', () => {
    process.env.STATIONS_DB_PATH = '/tmp/definitely-missing-antenna-catalog.sqlite'
    expect(() => resolveDbPath()).toThrow(/does not exist/i)
  })

  it('supports injecting an in-memory database via setDbForTesting', async () => {
    const mem = new DatabaseSync(':memory:')
    initMinimalRadioStationTable(mem)
    await drizzle({ client: mem }).insert(radioStation).values({
      id: 'st-mem-1',
      name: 'Memory FM',
      slug: 'memory-fm',
      country: 'Brazil',
      countryCode: 'BR',
      language: 'portuguese',
      streamUrl: 'https://stream.example.com/mem-1',
      homepageUrl: null,
      logoUrl: null,
      tags: '[]',
      deletedAt: null,
    })
    setDbForTesting(mem)

    const db = getDb()
    expect(db.$client).toBe(mem)
    const [row] = await db
      .select({ id: radioStation.id, name: radioStation.name })
      .from(radioStation)
    expect(row).toMatchObject({ id: 'st-mem-1', name: 'Memory FM' })

    const lowered = mem
      .prepare("SELECT unicode_lower('Rádio MÚSICA') AS textVal, unicode_lower(NULL) AS nullVal")
      .get()
    expect(lowered).toMatchObject({ textVal: 'rádio música', nullVal: null })
  })
})
