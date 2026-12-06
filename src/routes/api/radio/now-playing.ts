import { createFileRoute } from '@tanstack/react-router'
import { getRequestUrl } from '@tanstack/react-start/server'
import { handleGetNowPlayingRequest } from '@/server/handlers/now-playing.server'

export const Route = createFileRoute('/api/radio/now-playing')({
  server: {
    handlers: {
      GET: async () => handleGetNowPlayingRequest(getRequestUrl()),
    },
  },
})
