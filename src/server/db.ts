import { PrismaClient } from '../../generated/prisma/client.js'
import { PrismaPg } from '@prisma/adapter-pg'

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback
  const parsed = Number.parseInt(raw, 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function createPrismaClient() {
  const connectionString = process.env['DATABASE_URL']
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is required')
  }

  const defaultPoolMax = process.env['NETLIFY'] ? 3 : 10
  const adapter = new PrismaPg({
    connectionString,
    max: parsePositiveInt(process.env['PG_POOL_MAX'], defaultPoolMax),
    idleTimeoutMillis: parsePositiveInt(process.env['PG_IDLE_TIMEOUT_MS'], 30_000),
    connectionTimeoutMillis: parsePositiveInt(process.env['PG_CONN_TIMEOUT_MS'], 10_000),
  })

  return new PrismaClient({ adapter })
}

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

let cachedClient: PrismaClient | undefined

export function getDb(): PrismaClient {
  if (process.env.NODE_ENV !== 'production') {
    if (!globalForPrisma.prisma) {
      globalForPrisma.prisma = createPrismaClient()
    }
    return globalForPrisma.prisma
  }

  if (!cachedClient) {
    cachedClient = createPrismaClient()
  }
  return cachedClient
}
