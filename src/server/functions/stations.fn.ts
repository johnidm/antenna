import { createServerFn } from '@tanstack/react-start'
import { validateFetchStationsInput } from '@/domain/station'
import {
  getCountries,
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
