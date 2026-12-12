import { describe, expect, it } from 'vitest'
import {
  filterSearch,
  parseStationsSearch,
  searchAfterTyping,
  toBrowseView,
  toggleCountrySearch,
  toggleViewSearch,
} from '@/features/stations/browse-view'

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

describe('toBrowseView', () => {
  it.each([
    [{}, { kind: 'recommendations' }],
    [
      { q: 'fm', favorites: true, country: 'Brazil' },
      { kind: 'search', query: 'fm' },
    ],
    [{ favorites: true, recent: true, tag: 'jazz' }, { kind: 'favorites' }],
    [{ recent: true, country: 'Brazil' }, { kind: 'recent' }],
    [{ country: 'Brazil' }, { kind: 'filtered', country: 'Brazil' }],
    [{ tag: 'jazz' }, { kind: 'filtered', tag: 'jazz' }],
    [
      { country: 'Brazil', tag: 'jazz' },
      { kind: 'filtered', country: 'Brazil', tag: 'jazz' },
    ],
  ])('reads %o as exactly one view', (search, view) => {
    expect(toBrowseView(search)).toEqual(view)
  })
})

describe('moving between views', () => {
  const brazilJazz = toBrowseView({ country: 'Brazil', tag: 'jazz' })

  it('opens Favorites and Recently Played, and closes them on a second click', () => {
    expect(toggleViewSearch(brazilJazz, 'favorites')).toEqual({ favorites: true })
    expect(toggleViewSearch(toBrowseView({ favorites: true }), 'favorites')).toEqual({})
    expect(toggleViewSearch(toBrowseView({ favorites: true }), 'recent')).toEqual({ recent: true })
    expect(toggleViewSearch(toBrowseView({ recent: true }), 'recent')).toEqual({})
  })

  it('picks a country on its own, and clears it on a second click', () => {
    expect(toggleCountrySearch(brazilJazz, 'Chile')).toEqual({ country: 'Chile' })
    expect(toggleCountrySearch(brazilJazz, 'Brazil')).toEqual({})
    expect(toggleCountrySearch(null, 'Brazil')).toEqual({ country: 'Brazil' })
  })

  it('combines a country and a genre', () => {
    expect(filterSearch('Brazil', 'rock')).toEqual({ country: 'Brazil', tag: 'rock' })
    expect(filterSearch('Brazil', null)).toEqual({ country: 'Brazil' })
    expect(filterSearch(null, null)).toEqual({})
  })

  it('searching replaces every other view', () => {
    expect(searchAfterTyping(brazilJazz, 'fm')).toEqual({ q: 'fm' })
    expect(searchAfterTyping(toBrowseView({ favorites: true }), 'fm')).toEqual({ q: 'fm' })
  })

  it('clearing the box leaves a search, and otherwise keeps the view', () => {
    expect(searchAfterTyping(toBrowseView({ q: 'fm' }), '')).toEqual({})
    expect(searchAfterTyping(brazilJazz, '')).toEqual({ country: 'Brazil', tag: 'jazz' })
    expect(searchAfterTyping(toBrowseView({ recent: true }), '')).toEqual({ recent: true })
  })
})
