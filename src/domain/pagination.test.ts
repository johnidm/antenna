import { describe, expect, it } from 'vitest'
import {
  API_DEFAULT_PAGE_SIZE,
  buildNextPageUrl,
  buildPrevPageUrl,
  clampPageSize,
  decodeCursor,
  encodeCursor,
  isValidStationId,
  MAX_PAGE_SIZE,
  UI_PAGE_SIZE,
} from '@/domain/pagination'

describe('domain/pagination', () => {
  it('exposes expected page size defaults and bounds', () => {
    expect(API_DEFAULT_PAGE_SIZE).toBe(20)
    expect(UI_PAGE_SIZE).toBe(32)
    expect(MAX_PAGE_SIZE).toBe(100)
  })

  it('validates station id format', () => {
    expect(isValidStationId('01950f4b-7c1d-7a2e-8b3f-123456789abc')).toBe(true)
    expect(isValidStationId('station_1')).toBe(true)
    expect(isValidStationId('')).toBe(false)
    expect(isValidStationId('bad id')).toBe(false)
    expect(isValidStationId('a'.repeat(65))).toBe(false)
    expect(isValidStationId(123)).toBe(false)
  })

  describe('clampPageSize', () => {
    it('falls back to default for missing, empty, or non-finite values', () => {
      expect(clampPageSize(undefined)).toBe(20)
      expect(clampPageSize(null)).toBe(20)
      expect(clampPageSize('')).toBe(20)
      expect(clampPageSize('abc')).toBe(20)
      expect(clampPageSize(Number.NaN)).toBe(20)
      expect(clampPageSize(Number.POSITIVE_INFINITY)).toBe(20)
    })

    it('clamps out-of-range and fractional numbers strictly to [1, maxSize]', () => {
      expect(clampPageSize(-10)).toBe(1)
      expect(clampPageSize(0)).toBe(1)
      expect(clampPageSize('1')).toBe(1)
      expect(clampPageSize(32.9)).toBe(32)
      expect(clampPageSize(100)).toBe(100)
      expect(clampPageSize(1000000)).toBe(100)
    })
  })

  it('round-trips cursor encoding and decoding', () => {
    const id = '01950f4b-7c1d-7a2e-8b3f-123456789abc'
    const encoded = encodeCursor(id)

    expect(encoded).not.toBe(id)
    expect(decodeCursor(encoded)).toBe(id)
  })

  it('throws on malformed base64 cursor', () => {
    expect(() => decodeCursor('%%%not-valid-base64%%%')).toThrow('Invalid cursor')
  })

  it('rejects empty, oversized, or non-ID decoded cursors', () => {
    expect(() => decodeCursor('')).toThrow('Invalid cursor')
    expect(() => decodeCursor('a'.repeat(129))).toThrow('Invalid cursor')
    expect(() => decodeCursor(btoa(''))).toThrow('Invalid cursor')
    expect(() => decodeCursor(btoa('id with spaces'))).toThrow('Invalid cursor')
    expect(() => decodeCursor(btoa('bad\x00id'))).toThrow('Invalid cursor')
    expect(() => decodeCursor(btoa('x'.repeat(65)))).toThrow('Invalid cursor')
  })

  describe('buildNextPageUrl', () => {
    it('returns null when nextCursor is null', () => {
      const url = new URL('https://antenna.show/api/radio/stations?pageSize=20')
      expect(buildNextPageUrl(url, null)).toBeNull()
    })

    it('sets cursor, removes before, and preserves filter params including q', () => {
      const url = new URL(
        'https://antenna.show/api/radio/stations?pageSize=10&q=rock&country=Brazil&sortBy=name&order=desc&before=oldCursor',
      )
      const next = buildNextPageUrl(url, 'nextCursor123')

      expect(next).not.toBeNull()
      if (!next) throw new Error('Expected next URL')
      const parsed = new URL(next)
      expect(parsed.searchParams.get('cursor')).toBe('nextCursor123')
      expect(parsed.searchParams.get('before')).toBeNull()
      expect(parsed.searchParams.get('pageSize')).toBe('10')
      expect(parsed.searchParams.get('q')).toBe('rock')
      expect(parsed.searchParams.get('country')).toBe('Brazil')
      expect(parsed.searchParams.get('sortBy')).toBe('name')
      expect(parsed.searchParams.get('order')).toBe('desc')
    })
  })

  describe('buildPrevPageUrl', () => {
    it('returns null when prevCursor is null', () => {
      const url = new URL('https://antenna.show/api/radio/stations?pageSize=20')
      expect(buildPrevPageUrl(url, null)).toBeNull()
    })

    it('sets before, removes cursor, and preserves filter params including q', () => {
      const url = new URL(
        'https://antenna.show/api/radio/stations?pageSize=10&q=jazz&tag=jazz&cursor=oldCursor',
      )
      const prev = buildPrevPageUrl(url, 'prevCursor456')

      expect(prev).not.toBeNull()
      if (!prev) throw new Error('Expected prev URL')
      const parsed = new URL(prev)
      expect(parsed.searchParams.get('before')).toBe('prevCursor456')
      expect(parsed.searchParams.get('cursor')).toBeNull()
      expect(parsed.searchParams.get('pageSize')).toBe('10')
      expect(parsed.searchParams.get('q')).toBe('jazz')
      expect(parsed.searchParams.get('tag')).toBe('jazz')
    })
  })
})
