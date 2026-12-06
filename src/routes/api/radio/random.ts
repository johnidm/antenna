import { createFileRoute } from '@tanstack/react-router'
import { getRequestUrl } from '@tanstack/react-start/server'
import { handleGetRandomStationRequest } from '@/server/handlers/stations.server'

export const Route = createFileRoute('/api/radio/random')({
  server: {
    handlers: {
      GET: async () => handleGetRandomStationRequest(getRequestUrl()),
    },
  },
})
