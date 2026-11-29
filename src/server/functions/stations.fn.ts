import { createServerFn } from '@tanstack/react-start'
import { validateFetchStationsInput, validateStationIdInput } from '@/domain/station'
import {
  getCountries,
  getNextPlayableStation,
  getPreviousPlayableStation,
  getStationCount,
  listStationsForUi,
} from '@/server/services/stations.service'

export const fetchStationCount = createServerFn({ method: 'GET' }).handler(async () => {
  return getStationCount()
})

export const fetchCountries = createServerFn({ method: 'GET' }).handler(async () => {
  return getCountries()
})

export const fetchStations = createServerFn({ method: 'GET' })
  .inputValidator(validateFetchStationsInput)
  .handler(async ({ data }) => {
    return listStationsForUi(data)
  })

export const fetchNextStation = createServerFn({ method: 'GET' })
  .inputValidator(validateStationIdInput)
  .handler(async ({ data }) => {
    return getNextPlayableStation(data.id)
  })

export const fetchPreviousStation = createServerFn({ method: 'GET' })
  .inputValidator(validateStationIdInput)
  .handler(async ({ data }) => {
    return getPreviousPlayableStation(data.id)
  })
