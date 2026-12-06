import { useEffect, useRef } from 'react'
import type { NowPlaying } from '@/domain/now-playing'
import { type Station, toSafeHttpUrl } from '@/domain/station'

const ANTENNA_FALLBACK_ARTWORK: MediaImage[] = [
  { src: '/logo/web-app-manifest-192x192.png', sizes: '192x192', type: 'image/png' },
  { src: '/logo/web-app-manifest-512x512.png', sizes: '512x512', type: 'image/png' },
]

const MANAGED_ACTIONS: MediaSessionAction[] = [
  'play',
  'pause',
  'stop',
  'previoustrack',
  'nexttrack',
  'seekbackward',
  'seekforward',
  'seekto',
]

function isRasterLogoUrl(url: string): boolean {
  try {
    const pathname = new URL(url).pathname.toLowerCase()
    return !pathname.endsWith('.svg')
  } catch {
    return false
  }
}

function buildMediaArtwork(logoUrl: string | null): MediaImage[] {
  const safeLogo = toSafeHttpUrl(logoUrl)
  if (safeLogo && isRasterLogoUrl(safeLogo)) {
    return [{ src: safeLogo }, ...ANTENNA_FALLBACK_ARTWORK]
  }
  return ANTENNA_FALLBACK_ARTWORK
}

function setActionHandlerSafe(
  mediaSession: MediaSession,
  action: MediaSessionAction,
  handler: MediaSessionActionHandler | null,
): void {
  try {
    mediaSession.setActionHandler(action, handler)
  } catch {
    // Some browsers throw TypeError for unsupported actions (e.g. 'stop' on older Safari)
  }
}

function getMediaSession(): MediaSession | null {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
    return null
  }
  return navigator.mediaSession ?? null
}

type UseMediaSessionOptions = {
  station: Station | null
  nowPlaying?: NowPlaying | null
  isPlaying: boolean
  canPrev: boolean
  canNext: boolean
  onPlay: () => void
  onPause: () => void
  onPrev: () => void
  onNext: () => void
}

export function useMediaSession({
  station,
  nowPlaying = null,
  isPlaying,
  canPrev,
  canNext,
  onPlay,
  onPause,
  onPrev,
  onNext,
}: UseMediaSessionOptions): void {
  const callbacksRef = useRef({ onPlay, onPause, onPrev, onNext })
  callbacksRef.current = { onPlay, onPause, onPrev, onNext }

  const hasStation = station !== null
  const stationName = station?.name ?? null
  const stationCountry = station?.country ?? null
  const stationLogoUrl = station?.logoUrl ?? null
  const trackTitle = nowPlaying?.title ?? null
  const trackArtist = nowPlaying?.artist ?? null

  useEffect(() => {
    const mediaSession = getMediaSession()
    if (!mediaSession) return

    if (!stationName) {
      mediaSession.metadata = null
      return
    }

    if (typeof MediaMetadata !== 'undefined') {
      const title = trackTitle ?? stationName
      const artist = trackTitle
        ? (trackArtist ?? stationName)
        : stationCountry?.trim() || 'Live Radio'
      const album = trackTitle && trackArtist ? stationName : 'Antenna'

      mediaSession.metadata = new MediaMetadata({
        title,
        artist,
        album,
        artwork: buildMediaArtwork(stationLogoUrl),
      })
    }
  }, [stationName, stationCountry, stationLogoUrl, trackTitle, trackArtist])

  useEffect(() => {
    const mediaSession = getMediaSession()
    if (!mediaSession) return

    mediaSession.playbackState = !hasStation ? 'none' : isPlaying ? 'playing' : 'paused'
  }, [hasStation, isPlaying])

  useEffect(() => {
    const mediaSession = getMediaSession()
    if (!mediaSession) return

    if (!hasStation) {
      for (const action of MANAGED_ACTIONS) {
        setActionHandlerSafe(mediaSession, action, null)
      }
      return
    }

    setActionHandlerSafe(mediaSession, 'play', () => callbacksRef.current.onPlay())
    setActionHandlerSafe(mediaSession, 'pause', () => callbacksRef.current.onPause())
    setActionHandlerSafe(mediaSession, 'stop', () => callbacksRef.current.onPause())
    setActionHandlerSafe(
      mediaSession,
      'previoustrack',
      canPrev ? () => callbacksRef.current.onPrev() : null,
    )
    setActionHandlerSafe(
      mediaSession,
      'nexttrack',
      canNext ? () => callbacksRef.current.onNext() : null,
    )
    setActionHandlerSafe(mediaSession, 'seekbackward', null)
    setActionHandlerSafe(mediaSession, 'seekforward', null)
    setActionHandlerSafe(mediaSession, 'seekto', null)
  }, [hasStation, canPrev, canNext])

  useEffect(() => {
    return () => {
      const mediaSession = getMediaSession()
      if (!mediaSession) return
      for (const action of MANAGED_ACTIONS) {
        setActionHandlerSafe(mediaSession, action, null)
      }
      mediaSession.metadata = null
      mediaSession.playbackState = 'none'
    }
  }, [])
}
