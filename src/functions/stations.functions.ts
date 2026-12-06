import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import {
  validateFetchRandomStationInput,
  validateFetchStationsInput,
  validateStationIdInput,
} from '@/domain/station'
import { resolveCountryCodeFromHeaders } from '@/server/request-geo.server'
import {
  getCountries,
  getRandomStationForUi,
  getStationCount,
  getStationProfile,
  listStationsForUi,
  resolveUserCountry,
} from '@/server/services/stations.server'

// Intentionally no Cache-Control here: these RPCs are also called from page loaders
// during SSR, and setResponseHeader would stamp the HTML document response.
// Cache HTTP responses at the REST handler / route `headers()` layer instead.

export const fetchStationCount = createServerFn({ method: 'GET' }).handler(async () => {
  return getStationCount()
})

export const fetchCountries = createServerFn({ method: 'GET' }).handler(async () => {
  return getCountries()
})

export const fetchUserCountry = createServerFn({ method: 'GET' }).handler(async () => {
  const countryCode = resolveCountryCodeFromHeaders(getRequest().headers)
  return resolveUserCountry(countryCode)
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

export const fetchRandomStation = createServerFn({ method: 'GET' })
  .validator(validateFetchRandomStationInput)
  .handler(async ({ data }) => {
    return getRandomStationForUi(data)
  })
