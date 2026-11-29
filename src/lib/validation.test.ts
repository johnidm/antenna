import { describe, expect, it } from 'vitest'
import {
  clampPageSize,
  toSafeHttpUrl,
  validateFetchStationsInput,
  validateStationIdInput,
} from '@/lib/validation'

describe('validation helpers', () => {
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

  describe('validateFetchStationsInput', () => {
    it('returns default pageSize when input is undefined or null', () => {
      expect(validateFetchStationsInput(undefined)).toEqual({ pageSize: 20 })
      expect(validateFetchStationsInput(null)).toEqual({ pageSize: 20 })
    })

    it('rejects non-object inputs', () => {
      expect(() => validateFetchStationsInput('rock')).toThrow()
      expect(() => validateFetchStationsInput([])).toThrow()
    })

    it('trims, bounds, and clamps valid fields', () => {
      const longQuery = 'a'.repeat(250)
      const longCountry = 'b'.repeat(150)

      const result = validateFetchStationsInput({
        query: `  ${longQuery}  `,
        country: `  ${longCountry}  `,
        cursorId: '01950f4b-7c1d-7a2e-8b3f-123456789abc',
        pageSize: 10000,
      })

      expect(result.query).toHaveLength(200)
      expect(result.country).toHaveLength(100)
      expect(result.cursorId).toBe('01950f4b-7c1d-7a2e-8b3f-123456789abc')
      expect(result.pageSize).toBe(100)
    })

    it('normalizes whitespace-only strings to undefined', () => {
      expect(
        validateFetchStationsInput({
          query: '   ',
          country: '',
          cursorId: '',
          pageSize: 32,
        }),
      ).toEqual({
        query: undefined,
        country: undefined,
        cursorId: undefined,
        pageSize: 32,
      })
    })

    it('rejects non-string query/country and invalid cursorId', () => {
      expect(() => validateFetchStationsInput({ query: 123 })).toThrow('Invalid query')
      expect(() => validateFetchStationsInput({ country: { eq: 'BR' } })).toThrow('Invalid country')
      expect(() => validateFetchStationsInput({ cursorId: 'invalid cursor!' })).toThrow(
        'Invalid cursorId',
      )
      expect(() => validateFetchStationsInput({ cursorId: 42 })).toThrow('Invalid cursorId')
    })
  })

  describe('validateStationIdInput', () => {
    it('accepts valid station ids', () => {
      expect(
        validateStationIdInput({ id: '01950f4b-7c1d-7a2e-8b3f-123456789abc' }),
      ).toEqual({ id: '01950f4b-7c1d-7a2e-8b3f-123456789abc' })
    })

    it('rejects missing, empty, or malformed ids', () => {
      expect(() => validateStationIdInput(null)).toThrow()
      expect(() => validateStationIdInput({})).toThrow('Invalid station id')
      expect(() => validateStationIdInput({ id: '' })).toThrow('Invalid station id')
      expect(() => validateStationIdInput({ id: 'bad id' })).toThrow('Invalid station id')
      expect(() => validateStationIdInput({ id: 'a'.repeat(65) })).toThrow('Invalid station id')
    })
  })

  describe('toSafeHttpUrl', () => {
    it('allows valid http and https URLs', () => {
      expect(toSafeHttpUrl('https://antenna.show/radio')).toBe('https://antenna.show/radio')
      expect(toSafeHttpUrl('  http://example.com:8080/stream  ')).toBe(
        'http://example.com:8080/stream',
      )
    })

    it('rejects dangerous schemes, relative paths, and malformed URLs', () => {
      expect(toSafeHttpUrl(null)).toBeNull()
      expect(toSafeHttpUrl(undefined)).toBeNull()
      expect(toSafeHttpUrl('')).toBeNull()
      expect(toSafeHttpUrl('   ')).toBeNull()
      expect(toSafeHttpUrl('javascript:alert(1)')).toBeNull()
      expect(toSafeHttpUrl('JAVASCRIPT:alert(1)')).toBeNull()
      expect(toSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeNull()
      expect(toSafeHttpUrl('vbscript:msgbox(1)')).toBeNull()
      expect(toSafeHttpUrl('file:///etc/passwd')).toBeNull()
      expect(toSafeHttpUrl('not a url')).toBeNull()
      expect(toSafeHttpUrl('/relative/path')).toBeNull()
    })
  })
})
