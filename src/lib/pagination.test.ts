import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
  buildNextPageUrl,
  buildPrevPageUrl,
  decodeCursor,
  encodeCursor,
} from '@/lib/pagination'

describe('pagination utilities', () => {
  it('exposes expected page size defaults and bounds', () => {
    expect(DEFAULT_PAGE_SIZE).toBe(20)
    expect(MAX_PAGE_SIZE).toBe(100)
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

    it('sets cursor, removes before, and preserves filter params', () => {
      const url = new URL(
        'https://antenna.show/api/radio/stations?pageSize=10&country=Brazil&sortBy=name&order=desc&before=oldCursor',
      )
      const next = buildNextPageUrl(url, 'nextCursor123')

      expect(next).not.toBeNull()
      const parsed = new URL(next!)
      expect(parsed.searchParams.get('cursor')).toBe('nextCursor123')
      expect(parsed.searchParams.get('before')).toBeNull()
      expect(parsed.searchParams.get('pageSize')).toBe('10')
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

    it('sets before, removes cursor, and preserves filter params', () => {
      const url = new URL(
        'https://antenna.show/api/radio/stations?pageSize=10&tag=jazz&cursor=oldCursor',
      )
      const prev = buildPrevPageUrl(url, 'prevCursor456')

      expect(prev).not.toBeNull()
      const parsed = new URL(prev!)
      expect(parsed.searchParams.get('before')).toBe('prevCursor456')
      expect(parsed.searchParams.get('cursor')).toBeNull()
      expect(parsed.searchParams.get('pageSize')).toBe('10')
      expect(parsed.searchParams.get('tag')).toBe('jazz')
    })
  })
})
