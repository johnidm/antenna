import { describe, expect, it } from 'vitest'
import {
  extractUrls,
  MAX_EXTRACTION_INPUT_LENGTH,
  normalizeStationExtraction,
  type RawStationExtraction,
  validateStationExtractionInput,
} from '@/domain/station-extraction'

const EMPTY: RawStationExtraction = {
  name: null,
  streamUrl: null,
  country: null,
  countryCode: null,
  genres: [],
  homepageUrl: null,
  logoUrl: null,
}

const countries = [{ name: 'Brazil', code: 'BR', stationCount: 1 }]

function normalize(raw: Partial<RawStationExtraction>, sourceText = '') {
  return normalizeStationExtraction({ ...EMPTY, ...raw }, { sourceText, countries })
}

describe('validateStationExtractionInput', () => {
  it('accepts content up to the limit', () => {
    const content = 'a'.repeat(MAX_EXTRACTION_INPUT_LENGTH)
    expect(validateStationExtractionInput({ content })).toEqual({ content })
  })

  it('rejects empty, oversized and non-string content', () => {
    for (const content of ['  ', 'a'.repeat(MAX_EXTRACTION_INPUT_LENGTH + 1), 42]) {
      expect(() => validateStationExtractionInput({ content })).toThrow()
    }
    expect(() => validateStationExtractionInput(null)).toThrow()
  })
})

describe('extractUrls', () => {
  it('finds http and www addresses without trailing punctuation', () => {
    expect(extractUrls('See https://a.example/live, or (www.b.example).')).toEqual([
      'https://a.example/live',
      'https://www.b.example/',
    ])
  })
})

describe('normalizeStationExtraction', () => {
  it('drops URLs that are not in the source material', () => {
    const sourceText = 'Stream: https://a.example/live'
    expect(
      normalize(
        {
          streamUrl: 'https://a.example/invented',
          homepageUrl: 'https://other.example/',
          logoUrl: 'javascript:alert(1)',
        },
        sourceText,
      ),
    ).toEqual({})
    expect(normalize({ streamUrl: 'https://a.example/live' }, sourceText)).toEqual({
      streamUrl: 'https://a.example/live',
    })
  })

  it('accepts a home page written as a bare domain', () => {
    const raw = { homepageUrl: 'https://aurora.example' }
    expect(normalize(raw, 'Visit aurora.example.')).toEqual({
      homepageUrl: 'https://aurora.example/',
    })
    expect(normalize(raw, 'Visit radio-aurora.example or aurora.example.org')).toEqual({})
  })

  it('matches catalog countries by name or code and keeps unknown ones', () => {
    expect(normalize({ country: 'brazil' }).country).toBe('Brazil')
    expect(normalize({ country: 'Brasil', countryCode: 'br' }).country).toBe('Brazil')
    expect(normalize({ country: 'Atlantis' }).country).toBe('Atlantis')
  })

  it('lowercases genres, uses catalog tags, removes duplicates and keeps five', () => {
    expect(normalize({ genres: ['jazz', 'Jazz', 'Hip-Hop', 'MPB, Samba', 'A', 'b', 'c'] })).toEqual(
      {
        genres: ['jazz', 'hiphop', 'mpb samba', 'a', 'b'],
      },
    )
  })
})
