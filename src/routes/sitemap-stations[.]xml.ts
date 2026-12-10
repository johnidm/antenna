import { createFileRoute } from '@tanstack/react-router'
import { getRequestUrl } from '@tanstack/react-start/server'
import { handleStationsSitemapRequest } from '@/server/handlers/sitemap.server'

export const Route = createFileRoute('/sitemap-stations.xml')({
  server: {
    handlers: {
      GET: async () => handleStationsSitemapRequest(getRequestUrl()),
    },
  },
})
