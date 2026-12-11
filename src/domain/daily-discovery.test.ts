import { describe, expect, it } from 'vitest'
import { getNextUtcMidnight, getUtcDayNumber, pickDailyIndex } from '@/domain/daily-discovery'

describe('daily discovery', () => {
  it('changes day only at UTC midnight', () => {
    const start = getUtcDayNumber(new Date('2026-12-11T00:00:00Z'))
    expect(getUtcDayNumber(new Date('2026-12-11T23:59:59.999Z'))).toBe(start)
    expect(getUtcDayNumber(new Date('2026-12-12T00:00:00Z'))).toBe(start + 1)
  })

  it('computes the next UTC midnight', () => {
    const next = '2026-12-12T00:00:00.000Z'
    expect(getNextUtcMidnight(new Date('2026-12-11T00:00:00Z')).toISOString()).toBe(next)
    expect(getNextUtcMidnight(new Date('2026-12-11T23:59:59Z')).toISOString()).toBe(next)
  })

  it.each([1, 2, 3, 6, 100, 10_451])('visits all %i stations before repeating', (count) => {
    const seen = new Set<number>()
    for (let day = 20_000; day < 20_000 + count; day++) {
      const index = pickDailyIndex(day, count)
      expect(index).toBeGreaterThanOrEqual(0)
      expect(index).toBeLessThan(count)
      seen.add(index)
    }
    expect(seen.size).toBe(count)
  })

  it('returns 0 for an empty pool', () => {
    expect(pickDailyIndex(20_000, 0)).toBe(0)
  })
})
