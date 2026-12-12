import { describe, expect, it } from 'vitest'
import { claimUniqueSlug, isValidStationSlug, slugifyStationName } from '@/domain/slug'

describe('slugifyStationName', () => {
  it.each([
    ['Cruise 1323 - Adelaide - 1323 AM (MP3)', 'cruise-1323-adelaide-1323-am-mp3'],
    ['Rádio Clube Paranaense', 'radio-clube-paranaense'],
    ['"The Mighty"1290 GLI', 'the-mighty-1290-gli'],
    ['!DEEJAY MIXES!', 'deejay-mixes'],
    ['Русское Радио', 'русское-радио'],
    ['ＦＭ横浜', 'fm横浜'],
  ])('slugifies %j', (name, expected) => {
    expect(slugifyStationName(name)).toBe(expected)
  })

  it('falls back when no letters or digits remain', () => {
    expect(slugifyStationName('🎵🎶')).toBe('station')
    expect(slugifyStationName('   ')).toBe('station')
  })

  it('caps long names on a dash boundary', () => {
    const slug = slugifyStationName('word '.repeat(40))
    expect(slug.length).toBeLessThanOrEqual(80)
    expect(slug.endsWith('-')).toBe(false)
    expect(slug.endsWith('word')).toBe(true)
  })

  it('never produces a UUID-shaped slug', () => {
    expect(slugifyStationName('069EA663-6372-7431-8000-D402D8B69FB2')).toBe(
      '069ea663-6372-7431-8000-d402d8b69fb2-station',
    )
  })

  it('always produces a valid slug', () => {
    for (const name of ['Rádio', 'Русское Радио', '🎵', 'ＦＭ横浜', 'Ǆemal FM', 'İstanbul FM']) {
      expect(isValidStationSlug(slugifyStationName(name))).toBe(true)
    }
  })
})

function assignUniqueSlugs(names: string[], used = new Set<string>()): string[] {
  return names.map((name) => claimUniqueSlug(name, used))
}

describe('claimUniqueSlug', () => {
  it('suffixes duplicates in order', () => {
    expect(assignUniqueSlugs(['Cruise 1323', 'Cruise 1323', 'cruise-1323', 'Jazz'])).toEqual([
      'cruise-1323',
      'cruise-1323-2',
      'cruise-1323-3',
      'jazz',
    ])
  })

  it('respects slugs already taken', () => {
    expect(assignUniqueSlugs(['Jazz'], new Set(['jazz', 'jazz-2']))).toEqual(['jazz-3'])
  })

  it('skips suffixes taken by real names', () => {
    expect(assignUniqueSlugs(['Foo 2', 'Foo', 'Foo'])).toEqual(['foo-2', 'foo', 'foo-3'])
  })
})

describe('isValidStationSlug', () => {
  it.each(['jazz', 'radio-1', 'русское-радио'])('accepts %j', (value) => {
    expect(isValidStationSlug(value)).toBe(true)
  })

  it.each([
    '',
    'Jazz',
    'jazz--fm',
    '-jazz',
    'jazz-',
    'a/b',
    '..',
    'a b',
    'x'.repeat(101),
    42,
    null,
  ])('rejects %j', (value) => {
    expect(isValidStationSlug(value)).toBe(false)
  })
})
