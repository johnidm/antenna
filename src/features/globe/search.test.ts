import { describe, expect, it } from 'vitest'
import { parseGlobeSearch } from '@/features/globe/search'

describe('features/globe/search', () => {
  it('parses valid country and region params and drops blank or unknown values', () => {
    expect(parseGlobeSearch({})).toEqual({})
    expect(parseGlobeSearch({ country: '  Brazil  ', region: 'AMERICAS' })).toEqual({
      country: 'Brazil',
      region: 'americas',
    })
    expect(parseGlobeSearch({ country: '   ', region: 'invalid' })).toEqual({})
    expect(parseGlobeSearch({ region: 'all' })).toEqual({})
    expect(parseGlobeSearch({ country: 123, region: true })).toEqual({})
  })
})
