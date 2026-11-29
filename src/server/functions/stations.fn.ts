import { createServerFn } from '@tanstack/react-start'
import { setResponseHeader } from '@tanstack/react-start/server'
import { validateFetchStationsInput } from '@/domain/station'
import {
  getCountries,
  getStationCount,
  listStationsForUi,
} from '@/server/services/stations.service'

const METADATA_CACHE_CONTROL = 'public, max-age=60, s-maxage=300, stale-while-revalidate=600'

export const fetchStationCount = createServerFn({ method: 'GET' }).handler(async () => {
  setResponseHeader('Cache-Control', METADATA_CACHE_CONTROL)
  return getStationCount()
})

export const fetchCountries = createServerFn({ method: 'GET' }).handler(async () => {
  setResponseHeader('Cache-Control', METADATA_CACHE_CONTROL)
  return getCountries()
})

export const fetchStations = createServerFn({ method: 'GET' })
  .inputValidator(validateFetchStationsInput)
  .handler(async ({ data }) => {
    return listStationsForUi(data)
  })
