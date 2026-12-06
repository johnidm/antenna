import { createServerFn } from '@tanstack/react-start'
import { getStationCount } from '@/server/services/stations.server'
import pkg from '../../package.json' with { type: 'json' }

export const fetchAboutData = createServerFn({ method: 'GET' }).handler(async () => {
  return {
    count: await getStationCount(),
    version: pkg.version,
    year: new Date().getUTCFullYear(),
  }
})
