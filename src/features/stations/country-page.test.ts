import { describe, expect, it } from 'vitest'
import {
  buildCountryHead,
  buildCountryIntro,
  resolveHomeCanonical,
} from '@/features/stations/country-page'

const BRAZIL = { name: 'Brazil', code: 'BR', stationCount: 1200 }
const TINY = { name: 'Tuvalu', code: 'TV', stationCount: 1 }

const station = {
  id: 'abc',
  name: '</script><b>FM',
  slug: 'script-b-fm',
  country: 'Brazil',
  countryCode: 'BR',
  language: null,
  streamUrl: null,
  homepageUrl: null,
  logoUrl: null,
  tags: [],
}

describe('buildCountryIntro', () => {
  it('states the station count and top genres', () => {
    expect(buildCountryIntro(BRAZIL, [{ tag: 'pop', stationCount: 90 }])).toBe(
      'Antenna lists 1,200 stations from Brazil, free to play with no account. Popular genres here include Pop (90).',
    )
  })

  it('uses the singular and omits genres when there are none', () => {
    expect(buildCountryIntro(TINY, [])).toBe(
      'Antenna lists 1 station from Tuvalu, free to play with no account.',
    )
  })
})

describe('buildCountryHead', () => {
  it('indexes a country with enough stations and sets its canonical', () => {
    const head = buildCountryHead({ country: BRAZIL, stations: [], topGenres: [] })
    expect(head.links).toEqual([{ rel: 'canonical', href: 'https://antenna.show/countries/br' }])
    expect(head.meta).toContainEqual({ name: 'robots', content: 'index, follow' })
  })

  it('marks a thin country noindex without a canonical', () => {
    const head = buildCountryHead({ country: TINY, stations: [], topGenres: [] })
    expect(head.links).toEqual([])
    expect(head.meta).toContainEqual({ name: 'robots', content: 'noindex, follow' })
  })

  it('keeps station names from closing the JSON-LD script element', () => {
    const head = buildCountryHead({ country: BRAZIL, stations: [station], topGenres: [] })
    expect(head.scripts[0].children).not.toContain('</script>')
    expect(JSON.parse(head.scripts[0].children)['@graph'][0].mainEntity.numberOfItems).toBe(1)
  })
})

describe('resolveHomeCanonical', () => {
  it('points a country-only filter at the country page', () => {
    expect(resolveHomeCanonical({ country: 'Brazil' }, [BRAZIL])).toBe(
      'https://antenna.show/countries/br',
    )
  })

  it('falls back to the home URL for combined filters and thin countries', () => {
    expect(resolveHomeCanonical({ country: 'Brazil', tag: 'pop' }, [BRAZIL])).toBe(
      'https://antenna.show',
    )
    expect(resolveHomeCanonical({ country: 'Tuvalu' }, [TINY])).toBe('https://antenna.show')
    expect(resolveHomeCanonical({}, [BRAZIL])).toBe('https://antenna.show')
  })
})
