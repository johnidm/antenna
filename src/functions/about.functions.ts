import { createServerFn } from '@tanstack/react-start'
import { countStations } from '@/server/repositories/stations.server'
import pkg from '../../package.json' with { type: 'json' }

export const fetchAboutData = createServerFn({ method: 'GET' }).handler(async () => {
  return {
    count: await countStations(),
    version: pkg.version,
    year: new Date().getUTCFullYear(),
  }
})
