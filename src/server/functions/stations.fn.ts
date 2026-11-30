import { createServerFn } from '@tanstack/react-start'
import { validateFetchStationsInput, validateStationIdInput } from '@/domain/station'
import {
  getCountries,
  getStationCount,
  getStationProfile,
  listStationsForUi,
} from '@/server/services/stations.service'

// Intentionally no Cache-Control here: these RPCs are also called from page loaders
// during SSR, and setResponseHeader would stamp the HTML document response.
// Cache HTTP responses at the REST handler / route `headers()` layer instead.

export const fetchStationCount = createServerFn({ method: 'GET' }).handler(async () => {
  return getStationCount()
})

export const fetchCountries = createServerFn({ method: 'GET' }).handler(async () => {
  return getCountries()
})

export const fetchStations = createServerFn({ method: 'GET' })
  .validator(validateFetchStationsInput)
  .handler(async ({ data }) => {
    return listStationsForUi(data)
  })

export const fetchStationProfile = createServerFn({ method: 'GET' })
  .validator(validateStationIdInput)
  .handler(async ({ data }) => {
    return getStationProfile(data.id)
  })
