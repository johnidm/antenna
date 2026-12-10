import { createFileRoute } from '@tanstack/react-router'
import { handleSitemapIndexRequest } from '@/server/handlers/sitemap.server'

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: async () => handleSitemapIndexRequest(),
    },
  },
})
