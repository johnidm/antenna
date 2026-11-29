import { db } from '@/lib/db'

type SortField = 'name' | 'country'
type Order = 'asc' | 'desc'

interface GetStationsPaginatedOptions {
  pageSize: number
  cursorId?: string
  beforeId?: string
  sortBy: SortField
  order: Order
  query?: string
  country?: string
  language?: string
  tag?: string
}

interface PaginatedStationsResult {
  items: Awaited<ReturnType<typeof db.radioStation.findMany>>
  hasMore: boolean
  hasPrev: boolean
}

export class InvalidCursorError extends Error {
  constructor(message = 'Invalid cursor') {
    super(message)
    this.name = 'InvalidCursorError'
  }
}

function isRecordNotFoundError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 'P2025'
  )
}

export async function getRandomStations(take = 20) {
  if (take <= 0) return []

  const count = await db.radioStation.count()
  if (count === 0) return []

  const maxSkip = Math.max(0, count - take)
  const randomSkip = maxSkip === 0 ? 0 : Math.floor(Math.random() * (maxSkip + 1))

  return db.radioStation.findMany({
    skip: randomSkip,
    take,
  })
}

export async function getNextStation(id: string) {
  return db.radioStation.findFirst({
    where: {
      id: { gt: id },
      streamUrl: { not: null },
    },
    orderBy: { id: 'asc' },
  })
}

export async function getPreviousStation(id: string) {
  return db.radioStation.findFirst({
    where: {
      id: { lt: id },
      streamUrl: { not: null },
    },
    orderBy: { id: 'desc' },
  })
}

export async function getStationsPaginated(
  options: GetStationsPaginatedOptions
): Promise<PaginatedStationsResult> {
  const { pageSize, cursorId, beforeId, sortBy, order, query, country, language, tag } = options

  const isBackwards = beforeId !== undefined

  const activeOrder = isBackwards ? (order === 'asc' ? 'desc' : 'asc') : order
  const idOrder: 'asc' | 'desc' = isBackwards ? 'desc' : 'asc'

  const orderBy =
    sortBy === 'country'
      ? [{ country: activeOrder }, { id: idOrder }]
      : [{ name: activeOrder }, { id: idOrder }]

  const activeCursorId = isBackwards ? beforeId : cursorId

  let items: Awaited<ReturnType<typeof db.radioStation.findMany>>
  try {
    items = await db.radioStation.findMany({
      where: {
        ...(query !== undefined && query !== '' && {
          name: { contains: query, mode: 'insensitive' },
        }),
        ...(country !== undefined && { country }),
        ...(language !== undefined && { language }),
        ...(tag !== undefined && { tags: { has: tag } }),
      },
      orderBy,
      ...(activeCursorId !== undefined && { cursor: { id: activeCursorId }, skip: 1 }),
      take: pageSize + 1,
    })
  } catch (error) {
    if (activeCursorId !== undefined && isRecordNotFoundError(error)) {
      throw new InvalidCursorError()
    }
    throw error
  }

  const hasExtra = items.length > pageSize
  const pageItems = isBackwards
    ? items.slice(0, pageSize).reverse()
    : items.slice(0, pageSize)

  const hasMore = isBackwards ? pageItems.length > 0 : hasExtra
  const hasPrev = isBackwards ? hasExtra : cursorId !== undefined && pageItems.length > 0

  return {
    items: pageItems,
    hasMore,
    hasPrev,
  }
}
