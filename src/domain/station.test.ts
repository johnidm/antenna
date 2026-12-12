import { describe, expect, it } from 'vitest'
import {
  buildStationShareUrl,
  MAX_FILTER_LENGTH,
  MAX_QUERY_LENGTH,
  normalizeOptionalText,
  parseOrder,
  parseSortField,
  sanitizeStation,
  toSafeHttpUrl,
  validateFetchRandomStationInput,
  validateFetchStationsInput,
  validateStationKeyInput,
} from '@/domain/station'

describe('domain/station', () => {
  describe('parseSortField & parseOrder', () => {
    it('accepts valid sort fields and falls back to name', () => {
      expect(parseSortField('name')).toBe('name')
      expect(parseSortField('country')).toBe('country')
      expect(parseSortField('invalid')).toBe('name')
      expect(parseSortField(null)).toBe('name')
      expect(parseSortField(undefined)).toBe('name')
    })

    it('accepts valid orders and falls back to asc', () => {
      expect(parseOrder('asc')).toBe('asc')
      expect(parseOrder('desc')).toBe('desc')
      expect(parseOrder('random')).toBe('asc')
      expect(parseOrder(null)).toBe('asc')
      expect(parseOrder(undefined)).toBe('asc')
    })
  })

  describe('normalizeOptionalText', () => {
    it('trims, bounds, and drops blank values', () => {
      expect(normalizeOptionalText(undefined, MAX_QUERY_LENGTH)).toBeUndefined()
      expect(normalizeOptionalText(null, MAX_QUERY_LENGTH)).toBeUndefined()
      expect(normalizeOptionalText('   ', MAX_QUERY_LENGTH)).toBeUndefined()
      expect(normalizeOptionalText('  rock  ', MAX_QUERY_LENGTH)).toBe('rock')
      expect(normalizeOptionalText('a'.repeat(150), MAX_FILTER_LENGTH)).toHaveLength(100)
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
      const result = validateFetchStationsInput({
        query: `  ${'a'.repeat(250)}  `,
        country: `  ${'b'.repeat(150)}  `,
        cursorId: '01950f4b-7c1d-7a2e-8b3f-123456789abc',
        pageSize: 10000,
      })

      expect(result.query).toHaveLength(MAX_QUERY_LENGTH)
      expect(result.country).toHaveLength(MAX_FILTER_LENGTH)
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
      expect(() => validateFetchStationsInput({ tag: 123 })).toThrow('Invalid tag')
    })

    it('trims and bounds valid tag and countryCode filters', () => {
      const result = validateFetchStationsInput({
        tag: `  ${'t'.repeat(150)}  `,
        countryCode: ' tr ',
        pageSize: 32,
      })
      expect(result.tag).toHaveLength(MAX_FILTER_LENGTH)
      expect(result.countryCode).toBe('TR')
      expect(() => validateFetchStationsInput({ countryCode: 'BRA' })).toThrow(
        'Invalid countryCode',
      )
      expect(() => validateFetchStationsInput({ countryCode: 12 })).toThrow('Invalid countryCode')
    })
  })

  describe('validateStationKeyInput', () => {
    it('accepts slugs and legacy station ids', () => {
      expect(validateStationKeyInput({ key: 'cruise-1323-adelaide' })).toEqual({
        key: 'cruise-1323-adelaide',
      })
      expect(validateStationKeyInput({ key: 'русское-радио' })).toEqual({ key: 'русское-радио' })
      expect(validateStationKeyInput({ key: '01950f4b-7c1d-7a2e-8b3f-123456789abc' })).toEqual({
        key: '01950f4b-7c1d-7a2e-8b3f-123456789abc',
      })
    })

    it('rejects non-object inputs and invalid keys', () => {
      expect(() => validateStationKeyInput(null)).toThrow('Invalid station request input')
      expect(() => validateStationKeyInput('st-1')).toThrow('Invalid station request input')
      expect(() => validateStationKeyInput([])).toThrow('Invalid station request input')
      expect(() => validateStationKeyInput({ key: '' })).toThrow('Invalid station key')
      expect(() => validateStationKeyInput({ key: 'bad key!' })).toThrow('Invalid station key')
      expect(() => validateStationKeyInput({ key: '../etc' })).toThrow('Invalid station key')
      expect(() => validateStationKeyInput({ key: 123 })).toThrow('Invalid station key')
    })
  })

  describe('sanitizeStation', () => {
    it('keeps a valid stored slug', () => {
      expect(sanitizeStation({ id: 'st-1', name: 'Jazz', slug: 'jazz-fm' })?.slug).toBe('jazz-fm')
    })

    it('falls back to the id for stations persisted before slugs existed', () => {
      expect(sanitizeStation({ id: 'st-1', name: 'Jazz' })?.slug).toBe('st-1')
      expect(sanitizeStation({ id: 'st-1', name: 'Jazz', slug: 'Not A Slug' })?.slug).toBe('st-1')
    })
  })

  describe('buildStationShareUrl', () => {
    it('builds a percent-encoded slug URL', () => {
      expect(buildStationShareUrl({ slug: 'jazz-fm' })).toMatch(/\/stations\/jazz-fm$/)
      expect(buildStationShareUrl({ slug: 'радио' })).toMatch(
        /\/stations\/%D1%80%D0%B0%D0%B4%D0%B8%D0%BE$/,
      )
    })
  })

  describe('validateFetchRandomStationInput', () => {
    it('returns empty object when input is undefined or null', () => {
      expect(validateFetchRandomStationInput(undefined)).toEqual({})
      expect(validateFetchRandomStationInput(null)).toEqual({})
    })

    it('rejects non-object inputs', () => {
      expect(() => validateFetchRandomStationInput('Brazil')).toThrow(
        'Invalid random station request input',
      )
      expect(() => validateFetchRandomStationInput([])).toThrow(
        'Invalid random station request input',
      )
    })

    it('trims, bounds, and preserves valid filters and excludeId', () => {
      const result = validateFetchRandomStationInput({
        country: `  ${'b'.repeat(150)}  `,
        tag: `  ${'t'.repeat(150)}  `,
        excludeId: '01950f4b-7c1d-7a2e-8b3f-123456789abc',
      })

      expect(result.country).toHaveLength(MAX_FILTER_LENGTH)
      expect(result.tag).toHaveLength(MAX_FILTER_LENGTH)
      expect(result.excludeId).toBe('01950f4b-7c1d-7a2e-8b3f-123456789abc')
    })

    it('omits blank optional values', () => {
      expect(
        validateFetchRandomStationInput({
          country: '   ',
          tag: '',
          excludeId: '',
        }),
      ).toEqual({})
    })

    it('rejects invalid country, countryCode, tag, or excludeId values', () => {
      expect(() => validateFetchRandomStationInput({ country: 123 })).toThrow('Invalid country')
      expect(() => validateFetchRandomStationInput({ countryCode: 'INVALID' })).toThrow(
        'Invalid countryCode',
      )
      expect(validateFetchRandomStationInput({ countryCode: 'br' })).toEqual({ countryCode: 'BR' })
      expect(() => validateFetchRandomStationInput({ tag: ['jazz'] })).toThrow('Invalid tag')
      expect(() => validateFetchRandomStationInput({ excludeId: 'bad id!' })).toThrow(
        'Invalid excludeId',
      )
      expect(() => validateFetchRandomStationInput({ excludeId: 42 })).toThrow('Invalid excludeId')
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
