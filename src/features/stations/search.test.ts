import { describe, expect, it } from 'vitest'
import { parseStationsSearch } from '@/features/stations/search'

describe('parseStationsSearch', () => {
  it('returns empty object when params are absent or blank', () => {
    expect(parseStationsSearch({})).toEqual({})
    expect(parseStationsSearch({ q: '   ', country: '' })).toEqual({})
  })

  it('trims and bounds a valid q param', () => {
    expect(parseStationsSearch({ q: '  rock  ' })).toEqual({ q: 'rock' })

    const bounded = parseStationsSearch({ q: 'a'.repeat(300) })
    expect(bounded.q).toHaveLength(200)
  })

  it('q is exclusive: it drops country, tag and favorites', () => {
    expect(parseStationsSearch({ q: 's', country: 'China' })).toEqual({ q: 's' })
    expect(parseStationsSearch({ q: 'fm', country: 'Brazil', tag: 'jazz' })).toEqual({ q: 'fm' })
    expect(parseStationsSearch({ q: 'fm', favorites: true })).toEqual({ q: 'fm' })
  })

  it('trims and bounds a valid country param', () => {
    expect(parseStationsSearch({ country: '  Brazil  ' })).toEqual({ country: 'Brazil' })
    expect(parseStationsSearch({ country: 'b'.repeat(200) }).country).toHaveLength(100)
  })

  it('ignores non-string params cleanly', () => {
    expect(parseStationsSearch({ q: 123, country: ['Brazil'] })).toEqual({})
  })

  it('parses favorites flag and enforces mutual exclusivity with country', () => {
    expect(parseStationsSearch({ favorites: true })).toEqual({ favorites: true })
    expect(parseStationsSearch({ favorites: 'true' })).toEqual({ favorites: true })
    expect(parseStationsSearch({ favorites: '1' })).toEqual({ favorites: true })
    expect(parseStationsSearch({ favorites: 'false' })).toEqual({})
    expect(parseStationsSearch({ favorites: '0' })).toEqual({})
    expect(parseStationsSearch({ favorites: true, country: 'Brazil', tag: 'jazz' })).toEqual({
      favorites: true,
    })
  })

  it('trims and bounds valid tag param', () => {
    expect(parseStationsSearch({ tag: '  jazz  ' })).toEqual({ tag: 'jazz' })
    expect(parseStationsSearch({ tag: '   ' })).toEqual({})
    expect(parseStationsSearch({ tag: 't'.repeat(200) }).tag).toHaveLength(100)
  })
})
