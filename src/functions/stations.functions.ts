import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import {
  validateCountryCodeInput,
  validateFetchRandomStationInput,
  validateFetchStationsInput,
  validateStationKeyInput,
} from '@/domain/station'
import { resolveCountryCodeFromHeaders } from '@/server/request-geo.server'
import {
  getCountries,
  getCountryPage,
  getDailyDiscovery,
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

export const fetchDailyDiscovery = createServerFn({ method: 'GET' }).handler(async () => {
  return getDailyDiscovery()
})

export const fetchStations = createServerFn({ method: 'GET' })
  .validator(validateFetchStationsInput)
  .handler(async ({ data }) => {
    return listStationsForUi(data)
  })

export const fetchStationProfile = createServerFn({ method: 'GET' })
  .validator(validateStationKeyInput)
  .handler(async ({ data }) => {
    return getStationProfile(data.key)
  })

export const fetchCountryPage = createServerFn({ method: 'GET' })
  .validator(validateCountryCodeInput)
  .handler(async ({ data }) => {
    return getCountryPage(data.code)
  })

export const fetchRandomStation = createServerFn({ method: 'GET' })
  .validator(validateFetchRandomStationInput)
  .handler(async ({ data }) => {
    return getRandomStationForUi(data)
  })
