import type { Feature, FeatureCollection, Geometry, MultiLineString } from 'geojson'
import { feature, mesh } from 'topojson-client'
import { resolveAlpha2FromTopologyFeature } from '@/domain/geo'

type WorldAtlasCountryProperties = {
  name?: string
}

type TopoInput = Parameters<typeof mesh>[0]
type TopoGeometryObject = NonNullable<Parameters<typeof mesh>[1]>

type WorldAtlasTopology = TopoInput & {
  objects: {
    countries: TopoGeometryObject
  }
}

type GlobeCountryFeature = {
  feature: Feature<Geometry, WorldAtlasCountryProperties>
  alpha2: string | null
  name: string | null
}

export type WorldTopology = {
  countries: GlobeCountryFeature[]
  borders: MultiLineString
}

let cachedTopologyPromise: Promise<WorldTopology> | null = null

/**
 * Lazily loads Natural Earth 110m TopoJSON on the client and converts it once
 * into GeoJSON features + shared interior border meshes.
 */
export function loadWorldTopology(): Promise<WorldTopology> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('World topology can only be loaded in the browser'))
  }

  if (!cachedTopologyPromise) {
    cachedTopologyPromise = import('@cublya/world-atlas/countries-independent-110m.json')
      .then((mod) => {
        const topology = (mod.default ?? mod) as unknown as WorldAtlasTopology
        const collection = feature(
          topology,
          topology.objects.countries,
        ) as unknown as FeatureCollection<Geometry, WorldAtlasCountryProperties>
        const countries: GlobeCountryFeature[] = collection.features.map((item) => {
          const featureName = item.properties?.name
          const alpha2 = resolveAlpha2FromTopologyFeature(item.id, featureName)
          return {
            feature: item,
            alpha2,
            name: featureName ?? null,
          }
        })

        const borders = mesh(topology, topology.objects.countries, (a, b) => a !== b)

        return { countries, borders }
      })
      .catch((error: unknown) => {
        cachedTopologyPromise = null
        throw error
      })
  }

  return cachedTopologyPromise
}
