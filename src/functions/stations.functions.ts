import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import {
  type CountryCodeInput,
  type FetchRandomStationInput,
  type FetchStationsInput,
  type StationKeyInput,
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
  .validator((input: FetchStationsInput) => validateFetchStationsInput(input))
  .handler(async ({ data }) => {
    return listStationsForUi(data)
  })

export const fetchStationProfile = createServerFn({ method: 'GET' })
  .validator((input: StationKeyInput) => validateStationKeyInput(input))
  .handler(async ({ data }) => {
    return getStationProfile(data.key)
  })

export const fetchCountryPage = createServerFn({ method: 'GET' })
  .validator((input: CountryCodeInput) => validateCountryCodeInput(input))
  .handler(async ({ data }) => {
    return getCountryPage(data.code)
  })

export const fetchRandomStation = createServerFn({ method: 'GET' })
  .validator((input: FetchRandomStationInput) => validateFetchRandomStationInput(input))
  .handler(async ({ data }) => {
    return getRandomStationForUi(data)
  })
