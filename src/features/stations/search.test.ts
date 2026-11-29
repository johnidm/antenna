import { describe, expect, it } from 'vitest'
import { parseStationsSearch } from '@/features/stations/search'

describe('parseStationsSearch', () => {
  it('returns empty object when params are absent or blank', () => {
    expect(parseStationsSearch({})).toEqual({})
    expect(parseStationsSearch({ q: '   ', country: '' })).toEqual({})
  })

  it('trims and bounds valid q and country params', () => {
    expect(parseStationsSearch({ q: '  rock  ', country: '  Brazil  ' })).toEqual({
      q: 'rock',
      country: 'Brazil',
    })

    const bounded = parseStationsSearch({
      q: 'a'.repeat(300),
      country: 'b'.repeat(200),
    })
    expect(bounded.q).toHaveLength(200)
    expect(bounded.country).toHaveLength(100)
  })

  it('ignores non-string params cleanly', () => {
    expect(parseStationsSearch({ q: 123, country: ['Brazil'] })).toEqual({})
  })
})
