import atlas from '@cublya/world-atlas/countries-independent-110m.json' with { type: 'json' }
import type { FeatureCollection, Geometry, MultiLineString } from 'geojson'
import { feature, mesh } from 'topojson-client'
import { describe, expect, it } from 'vitest'
import { resolveAlpha2FromTopologyFeature } from '@/domain/geo'

type CountryProperties = {
  name?: string
}

type AtlasTopology = Parameters<typeof mesh>[0] & {
  objects: {
    countries: NonNullable<Parameters<typeof mesh>[1]>
  }
}

function loadIndependent110m() {
  const topology = atlas as unknown as AtlasTopology
  const collection = feature(topology, topology.objects.countries) as FeatureCollection<
    Geometry,
    CountryProperties
  >
  const borders = mesh(topology, topology.objects.countries, (a, b) => a !== b) as MultiLineString
  return { collection, borders }
}

function alpha2ForName(name: string): string | null {
  const { collection } = loadIndependent110m()
  const match = collection.features.find((item) => item.properties?.name === name)
  expect(match, name).toBeDefined()
  return resolveAlpha2FromTopologyFeature(match?.id, match?.properties?.name)
}

describe('features/globe/topology', () => {
  it('maps independent 110m ISO numeric ids and the Kosovo name fallback', () => {
    const { collection } = loadIndependent110m()

    expect(alpha2ForName('Brazil')).toBe('BR')
    expect(collection.features.find((item) => item.properties?.name === 'Brazil')?.id).toBe('076')

    expect(alpha2ForName('United States of America')).toBe('US')
    expect(
      collection.features.find((item) => item.properties?.name === 'United States of America')?.id,
    ).toBe('840')

    expect(alpha2ForName('France')).toBe('FR')
    expect(collection.features.find((item) => item.properties?.name === 'France')?.id).toBe('250')

    expect(alpha2ForName('Norway')).toBe('NO')
    expect(collection.features.find((item) => item.properties?.name === 'Norway')?.id).toBe('578')

    const kosovo = collection.features.find((item) => item.properties?.name === 'Kosovo')
    expect(kosovo).toBeDefined()
    expect(kosovo?.id).toBeUndefined()
    expect(resolveAlpha2FromTopologyFeature(kosovo?.id, kosovo?.properties?.name)).toBe('XK')
  })

  it('builds a non-empty shared interior border mesh', () => {
    const { borders } = loadIndependent110m()
    expect(borders.type).toBe('MultiLineString')
    expect(borders.coordinates.length).toBeGreaterThan(0)
  })
})
