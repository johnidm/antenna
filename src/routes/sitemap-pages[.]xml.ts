import { createFileRoute } from '@tanstack/react-router'
import { handlePagesSitemapRequest } from '@/server/handlers/sitemap.server'

export const Route = createFileRoute('/sitemap-pages.xml')({
  server: {
    handlers: {
      GET: () => handlePagesSitemapRequest(),
    },
  },
})
