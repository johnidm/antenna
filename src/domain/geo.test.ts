import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import {
  buildGlobeCatalog,
  COUNTRY_GEO_META,
  calculateCountryDistanceKm,
  filterGlobeCountriesByRegion,
  formatCoordinates,
  formatDistanceKm,
  isGlobeRegionId,
  resolveAlpha2FromTopologyFeature,
} from '@/domain/geo'
import type { CountrySummary } from '@/domain/station'

describe('domain/geo', () => {
  it('maps every active country_code in stations.sqlite to valid coordinates and region', () => {
    const dbPath = path.resolve(process.cwd(), 'src/server/data/stations.sqlite')
    const db = new DatabaseSync(dbPath, { readOnly: true })
    try {
      const rows = db
        .prepare(
          'SELECT DISTINCT UPPER(country_code) as code FROM radio_station WHERE deleted_at IS NULL AND country_code IS NOT NULL',
        )
        .all() as { code: string }[]

      expect(rows.length).toBeGreaterThan(150)

      const missing: string[] = []
      for (const { code } of rows) {
        const meta = COUNTRY_GEO_META[code]
        if (!meta) {
          missing.push(code)
          continue
        }
        expect(meta.lon).toBeGreaterThanOrEqual(-180)
        expect(meta.lon).toBeLessThanOrEqual(180)
        expect(meta.lat).toBeGreaterThanOrEqual(-90)
        expect(meta.lat).toBeLessThanOrEqual(90)
      }

      expect(missing).toEqual([])
    } finally {
      db.close()
    }
  })

  it('merges duplicate ISO-2 country summaries preferring clean UTF-8 names over mojibake', () => {
    const summaries: CountrySummary[] = [
      { name: 'Brazil', code: 'BR', stationCount: 780 },
      { name: 'TÃ¼rkiye', code: 'TR', stationCount: 237 },
      { name: 'Türkiye', code: 'TR', stationCount: 97 },
      { name: 'Japan', code: 'JP', stationCount: 410 },
    ]

    const catalog = buildGlobeCatalog(summaries)

    expect(catalog.countries).toHaveLength(3)
    expect(catalog.countries.map((c) => c.code)).toEqual(['BR', 'JP', 'TR'])
    expect(catalog.totalStations).toBe(780 + 237 + 97 + 410)
    expect(catalog.maxStationCount).toBe(780)

    const turkey = catalog.byCode.get('TR')
    expect(turkey).toBeDefined()
    expect(turkey?.name).toBe('Türkiye')
    expect(turkey?.primaryDbCountry).toBe('Türkiye')
    expect(turkey?.stationCount).toBe(334)
    expect(turkey?.useCountryCodeQuery).toBe(true)

    // Both raw spellings still resolve to the canonical merged entry
    expect(catalog.byNameLower.get('türkiye')?.code).toBe('TR')
    expect(catalog.byNameLower.get('tã¼rkiye')?.code).toBe('TR')

    const brazil = catalog.byCode.get('BR')
    expect(brazil?.useCountryCodeQuery).toBe(false)
  })

  it('filters countries by region while keeping Antarctica visible under World', () => {
    const catalog = buildGlobeCatalog([
      { name: 'Brazil', code: 'BR', stationCount: 780 },
      { name: 'Germany', code: 'DE', stationCount: 3300 },
      { name: 'Japan', code: 'JP', stationCount: 410 },
      { name: 'Antarctica', code: 'AQ', stationCount: 6 },
    ])

    expect(filterGlobeCountriesByRegion(catalog.countries, 'all')).toHaveLength(4)
    expect(filterGlobeCountriesByRegion(catalog.countries, 'americas').map((c) => c.code)).toEqual([
      'BR',
    ])
    expect(filterGlobeCountriesByRegion(catalog.countries, 'europe').map((c) => c.code)).toEqual([
      'DE',
    ])
    expect(filterGlobeCountriesByRegion(catalog.countries, 'asia').map((c) => c.code)).toEqual([
      'JP',
    ])
    expect(filterGlobeCountriesByRegion(catalog.countries, 'oceania')).toEqual([])
  })

  it('resolves ISO alpha-2 from world-atlas numeric IDs and Kosovo feature name', () => {
    expect(resolveAlpha2FromTopologyFeature('076', 'Brazil')).toBe('BR')
    expect(resolveAlpha2FromTopologyFeature(76, 'Brazil')).toBe('BR')
    expect(resolveAlpha2FromTopologyFeature('840', 'United States of America')).toBe('US')
    expect(resolveAlpha2FromTopologyFeature(undefined, 'Kosovo')).toBe('XK')
    expect(resolveAlpha2FromTopologyFeature(undefined, 'Unknown')).toBeNull()
  })

  it('formats geographic coordinates and validates region IDs', () => {
    expect(formatCoordinates(-51.93, -14.24)).toBe('14.2°S · 51.9°W')
    expect(formatCoordinates(138.25, 36.2)).toBe('36.2°N · 138.3°E')
    expect(formatCoordinates(0, 0)).toBe('0.0°N · 0.0°E')

    expect(isGlobeRegionId('europe')).toBe(true)
    expect(isGlobeRegionId('americas')).toBe(true)
    expect(isGlobeRegionId('all')).toBe(false)
    expect(isGlobeRegionId('mars')).toBe(false)
  })

  it('computes and formats great-circle distances between countries', () => {
    const brToJp = calculateCountryDistanceKm('BR', 'JP')
    expect(brToJp).not.toBeNull()
    expect(brToJp ?? 0).toBeGreaterThan(17_000)
    expect(brToJp ?? 0).toBeLessThan(20_000)
    expect(calculateCountryDistanceKm('BR', 'BR')).toBeNull()
    expect(calculateCountryDistanceKm('BR', 'ZZ')).toBeNull()
    expect(formatDistanceKm(9420)).toBe('9,420 km')
  })
})
