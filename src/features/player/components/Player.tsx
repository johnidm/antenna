import { Link } from '@tanstack/react-router'
import {
  Check,
  Dices,
  ExternalLink,
  Heart,
  Loader2,
  Pause,
  Play,
  RotateCw,
  Share2,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toSafeHttpUrl } from '@/domain/station'
import { useFavorites } from '@/features/favorites/useFavorites'
import { usePlayer } from '@/features/player/context/PlayerContext'
import { useAudio } from '@/features/player/hooks/useAudio'
import { useMediaSession } from '@/features/player/hooks/useMediaSession'
import { getStreamFailureMessage, setActiveStreamState } from '@/features/player/streamStatusStore'
import { StationAvatar } from '@/features/stations/components/StationAvatar'
import { useShareStation } from '@/features/stations/useShareStation'

export function Player() {
  const {
    currentStation,
    playRequestId,
    playPrev,
    playNext,
    playRandom,
    loading,
    randomLoading,
    activeCountryFilter,
    activeTagFilter,
    atStart,
    atEnd,
  } = usePlayer()
  const { isFavorite, toggleFavorite } = useFavorites()
  const { copied, share } = useShareStation()
  const [isMuted, setIsMuted] = useState(false)
  const [volume, setVolume] = useState(0.8)
  const handledPlayRequestIdRef = useRef(0)
  const lastSrcRef = useRef<string | null>(null)

  const src = currentStation?.streamUrl ?? null

  const {
    audioRef,
    status,
    failureReason,
    isPlaying,
    isBuffering,
    error,
    play,
    retry,
    pause,
    togglePlay,
    audioProps,
  } = useAudio({
    src,
  })

  useEffect(() => {
    setActiveStreamState(currentStation?.id ?? null, status, failureReason)
  }, [currentStation?.id, status, failureReason])

  useMediaSession({
    station: currentStation,
    isPlaying,
    canPrev: !loading && !atStart,
    canNext: !loading && !atEnd,
    onPlay: play,
    onPause: pause,
    onPrev: playPrev,
    onNext: () => {
      void playNext()
    },
  })

  // Sync volume & mute whenever values change OR when <audio> first mounts with a new src
  useEffect(() => {
    if (!src) return
    const el = audioRef.current
    if (!el) return
    el.volume = volume
    el.muted = isMuted
  }, [volume, isMuted, src, audioRef])

  useEffect(() => {
    if (playRequestId === handledPlayRequestIdRef.current) return
    if (!src || !audioRef.current) return
    handledPlayRequestIdRef.current = playRequestId
    const isSameSrc = lastSrcRef.current === src
    lastSrcRef.current = src
    if (isSameSrc && !audioRef.current.paused) return
    if (isSameSrc && status === 'offline') {
      retry()
      return
    }
    play()
  }, [playRequestId, src, audioRef, play, retry, status])

  function toggleMute() {
    setIsMuted((prev) => !prev)
  }

  function handleVolumeChange(nextVolume: number) {
    setVolume(nextVolume)
    if (nextVolume > 0 && isMuted) {
      setIsMuted(false)
    }
  }

  if (!currentStation) return null

  const favorited = isFavorite(currentStation.id)
  const safeHomepageUrl = toSafeHttpUrl(currentStation.homepageUrl)
  const title = currentStation.name.toUpperCase()
  const subtitle = (currentStation.country ?? 'ANTENNA_LIVE_TRANS')
    .toUpperCase()
    .replace(/\s+/g, '_')
  const isOffline = status === 'offline'
  const statusLabel = isOffline
    ? 'OFFLINE'
    : isBuffering
      ? 'BUFFERING'
      : isPlaying
        ? 'ONLINE'
        : 'READY'
  const failureMessage = error ?? getStreamFailureMessage(failureReason)

  const renderStatusIcon = () => {
    if (isPlaying) {
      return (
        <span className="player-eq" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      )
    }
    if (isBuffering) {
      return <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
    }
    if (isOffline) {
      return <WifiOff className="h-3 w-3" aria-hidden="true" />
    }
    return <span className="h-1.5 w-1.5 rounded-full bg-fg-muted/60" aria-hidden="true" />
  }
  const VolumeIcon = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  const effectiveVolume = isMuted ? 0 : volume
  const volumeFill = `${Math.round(effectiveVolume * 100)}%`
  const surpriseScope = [activeCountryFilter, activeTagFilter ? `#${activeTagFilter}` : null]
    .filter(Boolean)
    .join(' · ')
  const surpriseLabel = surpriseScope ? `Surprise me (${surpriseScope})` : 'Surprise me'

  const volumeSlider = (extraClassName: string) => (
    <input
      type="range"
      min={0}
      max={1}
      step={0.01}
      value={volume}
      onChange={(e) => handleVolumeChange(Number(e.target.value))}
      aria-label="Volume"
      className={`player-volume cursor-pointer appearance-none rounded-full ${extraClassName}`}
      style={{ ['--_fill' as string]: volumeFill }}
    />
  )

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:px-4 sm:pb-4">
      <section
        className="player-shell pointer-events-auto relative mx-auto w-full max-w-7xl overflow-hidden rounded-2xl border border-border"
        aria-label="Audio player"
      >
        {isBuffering && (
          <div className="relative h-[2px] w-full overflow-hidden bg-border/60">
            <div className="player-bar-buffer absolute inset-y-0 left-0 w-1/3 bg-fg/80" />
          </div>
        )}

        {isOffline && (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-2/90 px-3 py-2 sm:px-6"
          >
            <p className="flex min-w-0 items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-fg">
              <WifiOff className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
              <span className="truncate">Stream offline · {failureMessage}</span>
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={retry}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-fg bg-fg px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-bg transition-opacity hover:opacity-85"
              >
                <RotateCw className="h-3 w-3" aria-hidden="true" />
                Retry
              </button>
              {!atEnd && (
                <button
                  type="button"
                  onClick={() => {
                    void playNext()
                  }}
                  disabled={loading}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-border bg-surface px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-fg transition-colors hover:border-fg disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <SkipForward className="h-3 w-3" aria-hidden="true" />
                  Next station
                </button>
              )}
              {safeHomepageUrl && (
                <a
                  href={safeHomepageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-sm border border-border bg-surface px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  Website
                </a>
              )}
            </div>
          </div>
        )}

        {src && <audio ref={audioRef} src={src} preload="none" {...audioProps} />}

        <div className="mx-auto grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-6 sm:px-6 sm:py-4">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <div
              className={`player-avatar-ring relative shrink-0 rounded-lg ${isPlaying ? 'player-avatar-ring--active' : ''}`}
            >
              <StationAvatar
                stationId={currentStation.id}
                stationName={currentStation.name}
                logoUrl={currentStation.logoUrl}
                variant="compact"
              />
              {isPlaying && (
                <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center">
                  <span className="live-dot h-2 w-2 rounded-full bg-fg ring-2 ring-surface" />
                </span>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <Link
                to="/stations/$stationId"
                params={{ stationId: currentStation.id }}
                className="block truncate font-mono text-[13px] font-bold leading-tight tracking-wider text-fg underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:text-sm"
                title={currentStation.name}
              >
                {title}
              </Link>
              <div className="mt-1 flex items-center gap-2">
                <p className="truncate font-mono text-[10px] uppercase tracking-widest text-fg-muted sm:text-xs">
                  {subtitle}
                </p>
                <span
                  aria-hidden="true"
                  className="hidden h-1 w-1 shrink-0 rounded-full bg-border sm:inline-block"
                />
                <span
                  className={`hidden shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest sm:inline-flex ${
                    isPlaying || isOffline ? 'text-fg' : 'text-fg-muted'
                  }`}
                  aria-live="polite"
                >
                  {renderStatusIcon()}
                  {statusLabel}
                </span>
              </div>
            </div>
          </div>

          <div className="col-start-2 row-start-1 flex shrink-0 items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={playPrev}
              disabled={loading || atStart}
              aria-label="Previous station"
              className="player-btn h-10 w-10"
            >
              <SkipBack className="h-[18px] w-[18px]" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={isOffline ? 'Retry stream' : isPlaying ? 'Pause' : 'Play'}
              aria-pressed={isPlaying}
              className="player-btn player-btn--primary h-12 w-12 sm:h-13 sm:w-13"
            >
              {isBuffering ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : isOffline ? (
                <RotateCw className="h-5 w-5" />
              ) : isPlaying ? (
                <Pause className="h-5 w-5" fill="currentColor" />
              ) : (
                <Play className="h-5 w-5 translate-x-[1px]" fill="currentColor" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                void playNext()
              }}
              disabled={loading || atEnd}
              aria-label="Next station"
              className="player-btn h-10 w-10"
            >
              <SkipForward className="h-[18px] w-[18px]" />
            </button>

            <button
              type="button"
              onClick={() => {
                void playRandom()
              }}
              disabled={randomLoading}
              aria-label={surpriseLabel}
              aria-busy={randomLoading}
              title={surpriseLabel}
              className="player-btn h-9 w-9 sm:h-10 sm:w-10"
            >
              {randomLoading ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
              ) : (
                <Dices className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>

          <div className="col-span-3 row-start-2 -mt-1 flex items-center justify-between gap-3 sm:hidden">
            <span
              className={`inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest ${
                isPlaying || isOffline ? 'text-fg' : 'text-fg-muted'
              }`}
              aria-live="polite"
            >
              {renderStatusIcon()}
              {statusLabel}
            </span>
            {volumeSlider('h-1.5 w-24 shrink-0')}
          </div>

          <div className="col-start-3 row-start-1 flex items-center justify-end gap-1 sm:gap-1">
            {safeHomepageUrl && (
              <a
                href={safeHomepageUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${currentStation.name} homepage`}
                title="Open homepage"
                className="player-btn h-10 w-10 sm:h-10 sm:w-10"
              >
                <ExternalLink className="h-[18px] w-[18px]" />
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                void share(currentStation)
              }}
              aria-label={`Share ${currentStation.name}`}
              aria-live="polite"
              title={copied ? 'Link copied' : 'Share station'}
              className="player-btn h-10 w-10 sm:h-10 sm:w-10"
            >
              {copied ? (
                <Check className="h-[18px] w-[18px]" />
              ) : (
                <Share2 className="h-[18px] w-[18px]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => toggleFavorite(currentStation)}
              aria-label={favorited ? 'Remove from favorites' : 'Add to favorites'}
              aria-pressed={favorited}
              title={favorited ? 'Remove from favorites' : 'Add to favorites'}
              className={`player-btn h-10 w-10 sm:h-10 sm:w-10 ${favorited ? 'player-btn--active' : ''}`}
            >
              <Heart
                className="h-[18px] w-[18px]"
                fill={favorited ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
            </button>

            <span aria-hidden="true" className="mx-1 hidden h-6 w-px shrink-0 bg-border sm:block" />

            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              aria-pressed={isMuted}
              className="player-btn h-10 w-10 sm:h-10 sm:w-10"
            >
              <VolumeIcon className="h-[18px] w-[18px]" />
            </button>
            {volumeSlider('hidden h-1 w-24 sm:block sm:w-32')}
          </div>
        </div>
      </section>
    </div>
  )
}
