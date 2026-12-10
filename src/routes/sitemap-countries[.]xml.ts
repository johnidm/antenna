import { createFileRoute } from '@tanstack/react-router'
import { handleCountriesSitemapRequest } from '@/server/handlers/sitemap.server'

export const Route = createFileRoute('/sitemap-countries.xml')({
  server: {
    handlers: {
      GET: async () => handleCountriesSitemapRequest(),
    },
  },
})
