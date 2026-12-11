import { createFileRoute } from '@tanstack/react-router'
import { handleGetStreamRequest } from '@/server/handlers/stream-proxy.server'

export const Route = createFileRoute('/api/radio/stream')({
  server: {
    handlers: {
      GET: async ({ request }) => handleGetStreamRequest(request),
    },
  },
})
