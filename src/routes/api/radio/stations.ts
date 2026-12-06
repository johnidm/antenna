import { createFileRoute } from '@tanstack/react-router'
import { getRequestUrl } from '@tanstack/react-start/server'
import { handleGetStationsRequest } from '@/server/handlers/stations.server'

export const Route = createFileRoute('/api/radio/stations')({
  server: {
    handlers: {
      GET: async () => handleGetStationsRequest(getRequestUrl()),
    },
  },
})
