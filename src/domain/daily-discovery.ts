import type { Station } from '@/domain/station'

const MS_PER_DAY = 86_400_000
const GOLDEN_RATIO_FRACTION = 0.618

export type DailyDiscovery = {
  station: Station
  /** ISO timestamp at which the next daily station takes over. */
  expiresAt: string
}

export function getUtcDayNumber(date: Date): number {
  return Math.floor(date.getTime() / MS_PER_DAY)
}

export function getNextUtcMidnight(date: Date): Date {
  return new Date((getUtcDayNumber(date) + 1) * MS_PER_DAY)
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b)
}

/**
 * Maps a day to an index in `[0, count)`. The stride is coprime with `count`, so every
 * index is used once before any repeats, and consecutive days land far apart.
 */
export function pickDailyIndex(dayNumber: number, count: number): number {
  if (count <= 1) return 0

  let stride = Math.max(1, Math.floor(count * GOLDEN_RATIO_FRACTION))
  while (greatestCommonDivisor(stride, count) !== 1) stride++

  return (dayNumber * stride) % count
}
