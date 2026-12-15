import { Link } from '@tanstack/react-router'
import {
  Check,
  ChevronDown,
  ChevronUp,
  Dices,
  ExternalLink,
  Flag,
  Globe,
  Heart,
  Info,
  Loader2,
  Music,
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
  X,
} from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useOptionalSidebar } from '@/components/layout/SidebarContext'
import { formatNowPlaying, formatStreamSummary } from '@/domain/now-playing'
import { toSafeHttpUrl } from '@/domain/station'
import { useOptionalCommunityDialog } from '@/features/community/CommunityDialogContext'
import { useFavorites } from '@/features/favorites/useFavorites'
import { NowPlayingDeck } from '@/features/player/components/NowPlayingDeck'
import { usePlayerShortcuts } from '@/features/player/hooks/usePlayerShortcuts'
import { usePlayer } from '@/features/player/PlayerContext'
import { stationPlayback } from '@/features/player/station-playback'
import { getStreamFailureMessage } from '@/features/player/stream-status-store'
import { StationAvatar } from '@/features/stations/components/StationAvatar'
import { useShareStation } from '@/features/stations/useShareStation'
import { useCountries } from '@/hooks/useCountries'
import { useUserCountry } from '@/hooks/useUserCountry'

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect

export function Player() {
  const {
    currentStation,
    nowPlaying,
    streamInfo,
    trackHistory,
    visualizerMode,
    readFrequencyData,
    readTimeDomainData,
    isDeckExpanded,
    setDeckExpanded,
    toggleDeckExpanded,
    status,
    failureReason,
    isPlaying,
    isBuffering,
    isReconnecting,
    reconnectAttempt,
    maxReconnectAttempts,
    isWaitingForNetwork,
    error,
    volume,
    isMuted,
    retry,
    togglePlay,
    setVolume,
    toggleMute,
    playPrev,
    playNext,
    playRandom,
    closePlayer,
    loading,
    randomLoading,
    activeCountryFilter,
    activeTagFilter,
    atStart,
    atEnd,
  } = usePlayer()
  const sidebar = useOptionalSidebar()
  const countries = useCountries()
  const yourCountryName = useUserCountry()
  const { isFavorite, toggleFavorite } = useFavorites()
  const { copied, share } = useShareStation()
  const communityDialog = useOptionalCommunityDialog()
  const isCommunityDialogOpen = communityDialog?.isOpen ?? false
  const dockRef = useRef<HTMLDivElement | null>(null)
  const deckWrapperRef = useRef<HTMLDivElement | null>(null)
  const hasStation = Boolean(currentStation)
  const isOffline = status === 'offline'
  const action = currentStation ? stationPlayback(currentStation, status).action : null

  useIsomorphicLayoutEffect(() => {
    if (typeof document === 'undefined') return
    const root = document.documentElement

    if (!hasStation) {
      root.style.setProperty('--player-height', '0px')
      return
    }

    const dock = dockRef.current
    if (!dock) return

    const syncPlayerHeight = () => {
      const dockHeight = dock.getBoundingClientRect().height
      // Exclude the expandable NowPlayingDeck overlay so expanding details does not
      // compress underlying fixed-height views like the interactive globe.
      const deckHeight = deckWrapperRef.current?.getBoundingClientRect().height ?? 0
      const barHeight = Math.max(0, Math.ceil(dockHeight - deckHeight))
      root.style.setProperty('--player-height', `${barHeight}px`)
    }

    syncPlayerHeight()

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        root.style.setProperty('--player-height', '0px')
      }
    }

    const observer = new ResizeObserver(syncPlayerHeight)
    observer.observe(dock)
    if (deckWrapperRef.current) {
      observer.observe(deckWrapperRef.current)
    }

    return () => {
      observer.disconnect()
      root.style.setProperty('--player-height', '0px')
    }
  }, [hasStation, isDeckExpanded, isOffline])

  const userCountryCode = useMemo(() => {
    if (!yourCountryName) return null
    return countries.find((c) => c.name === yourCountryName)?.code ?? null
  }, [countries, yourCountryName])

  usePlayerShortcuts({
    enabled: Boolean(currentStation) && !isCommunityDialogOpen,
    isDeckExpanded,
    canPrev: !loading && !atStart,
    canNext: !loading && !atEnd,
    onTogglePlay: togglePlay,
    onToggleMute: toggleMute,
    onPlayPrev: playPrev,
    onPlayNext: () => {
      void playNext()
    },
    onPlayRandom: () => {
      void playRandom()
    },
    onToggleFavorite: () => {
      if (currentStation) toggleFavorite(currentStation)
    },
    onToggleDeck: toggleDeckExpanded,
    onCloseDeck: () => setDeckExpanded(false),
  })

  if (!currentStation) return null

  const desktopPlayerLeftOffset = sidebar
    ? sidebar.isDesktopCollapsed
      ? 'lg:left-[72px]'
      : 'lg:left-72'
    : ''

  const favorited = isFavorite(currentStation.id)
  const safeHomepageUrl = toSafeHttpUrl(currentStation.homepageUrl)
  const title = currentStation.name.toUpperCase()
  const subtitle = (currentStation.country ?? 'ANTENNA_LIVE_TRANS')
    .toUpperCase()
    .replace(/\s+/g, '_')
  const statusLabel = isOffline
    ? 'OFFLINE'
    : isReconnecting
      ? isWaitingForNetwork
        ? 'NO NETWORK'
        : `RECONNECTING ${reconnectAttempt}/${maxReconnectAttempts}`
      : isBuffering
        ? 'BUFFERING'
        : isPlaying
          ? 'ONLINE'
          : 'READY'
  const failureMessage = error ?? getStreamFailureMessage(failureReason)
  const streamSummary = formatStreamSummary(streamInfo)
  const formattedTrack = isPlaying && nowPlaying ? formatNowPlaying(nowPlaying) : null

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
    if (isBuffering || isReconnecting) {
      return <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
    }
    if (isOffline) {
      return <WifiOff className="h-3 w-3" aria-hidden="true" />
    }
    return <span className="h-1.5 w-1.5 rounded-full bg-fg-muted/60" aria-hidden="true" />
  }
  const VolumeIcon = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2
  const effectiveVolume = isMuted ? 0 : volume
  const volumePercent = Math.round(effectiveVolume * 100)
  const volumeFill = `${volumePercent}%`
  const surpriseScope = [activeCountryFilter, activeTagFilter ? `#${activeTagFilter}` : null]
    .filter(Boolean)
    .join(' · ')
  const surpriseLabel = surpriseScope ? `Surprise me (${surpriseScope})` : 'Surprise me'

  const volumeSlider = (idSuffix: 'mobile' | 'desktop', extraClassName: string) => (
    <input
      id={`player-volume-${idSuffix}`}
      name={`playerVolume-${idSuffix}`}
      type="range"
      min={0}
      max={1}
      step={0.01}
      value={volume}
      onChange={(e) => setVolume(Number(e.target.value))}
      aria-label="Volume"
      aria-valuetext={isMuted || volumePercent === 0 ? 'Muted' : `${volumePercent}%`}
      className={`player-volume cursor-pointer appearance-none rounded-full ${extraClassName}`}
      style={{ ['--_fill' as string]: volumeFill }}
    />
  )

  return (
    <div
      ref={dockRef}
      className={`pointer-events-none fixed bottom-0 left-0 right-0 z-40 px-3 pb-[calc(0.5rem+env(safe-area-inset-bottom))] transition-[left] duration-200 ease-out sm:px-6 sm:pb-4 ${desktopPlayerLeftOffset}`}
    >
      <section
        className="player-shell pointer-events-auto relative mx-auto w-full max-w-6xl overflow-hidden rounded-2xl border border-border"
        aria-label="Audio player"
      >
        {/* Polite screen-reader track announcement when ICY metadata updates */}
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {formattedTrack ? `Now playing: ${formattedTrack} on ${currentStation.name}` : ''}
        </p>

        {(isBuffering || isReconnecting) && (
          <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] w-full overflow-hidden bg-border/60">
            <div className="player-bar-buffer absolute inset-y-0 left-0 w-1/3 bg-fg/80" />
          </div>
        )}

        {isDeckExpanded && (
          <div ref={deckWrapperRef}>
            <NowPlayingDeck
              station={currentStation}
              nowPlaying={nowPlaying}
              streamInfo={streamInfo}
              trackHistory={trackHistory}
              userCountryCode={userCountryCode}
              isPlaying={isPlaying}
              isBuffering={isBuffering}
              isMuted={isMuted}
              volume={volume}
              visualizerMode={visualizerMode}
              readFrequencyData={readFrequencyData}
              readTimeDomainData={readTimeDomainData}
              favorited={favorited}
              copiedStationLink={copied}
              onToggleFavorite={() => toggleFavorite(currentStation)}
              onShareStation={() => {
                void share(currentStation)
              }}
              onPlayPrev={playPrev}
              onPlayRandom={() => {
                void playRandom()
              }}
              canPrev={!loading && !atStart}
              randomLoading={randomLoading}
              onReportStation={() =>
                communityDialog?.openReportDialog(
                  currentStation,
                  isOffline ? 'stream_unavailable' : undefined,
                )
              }
              onClose={() => setDeckExpanded(false)}
            />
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
            <div className="flex flex-wrap items-center gap-1.5">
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
              <button
                type="button"
                onClick={() =>
                  communityDialog?.openReportDialog(currentStation, 'stream_unavailable')
                }
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-border bg-surface px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg"
              >
                <Flag className="h-3 w-3" aria-hidden="true" />
                Report
              </button>
            </div>
          </div>
        )}

        <div className="mx-auto grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 px-3 py-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] xl:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:gap-5 sm:px-5 sm:py-3.5">
          {/* Left: Station identity + live ICY track + compact broadcast telemetry */}
          <div className="flex min-w-0 items-center gap-3 sm:gap-3.5">
            <div
              className={`player-avatar-ring relative shrink-0 rounded-lg ${isPlaying ? 'player-avatar-ring--active' : ''}`}
            >
              <StationAvatar
                stationId={currentStation.id}
                stationName={currentStation.name}
                logoUrl={currentStation.logoUrl}
                variant="compact"
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Link
                  to="/stations/$slug"
                  params={{ slug: currentStation.slug }}
                  className="min-w-0 truncate font-mono text-[13px] font-bold leading-tight tracking-wider text-fg underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none sm:text-sm"
                  title={currentStation.name}
                >
                  {title}
                </Link>
                {streamSummary && (
                  <span className="hidden shrink-0 rounded-xs border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-fg-muted xl:inline-block">
                    {streamSummary}
                  </span>
                )}
              </div>

              <div className="mt-1 flex items-center gap-2">
                {formattedTrack ? (
                  <p
                    className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[10px] tracking-wide text-fg sm:text-xs"
                    title={nowPlaying?.raw}
                  >
                    <Music className="h-3 w-3 shrink-0 text-fg-muted" aria-hidden="true" />
                    <span className="truncate">{formattedTrack}</span>
                  </p>
                ) : (
                  <p className="truncate font-mono text-[10px] uppercase tracking-widest text-fg-muted sm:text-xs">
                    {subtitle}
                  </p>
                )}
                <span
                  aria-hidden="true"
                  className="hidden h-1 w-1 shrink-0 rounded-full bg-border sm:inline-block"
                />
                <span
                  className={`hidden shrink-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest sm:inline-flex ${
                    isPlaying || isOffline || isReconnecting ? 'text-fg' : 'text-fg-muted'
                  }`}
                  aria-live="polite"
                >
                  {renderStatusIcon()}
                  {statusLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Center: Accessible transport controls */}
          <div className="col-start-2 row-start-1 flex shrink-0 items-center gap-0.5 sm:gap-1.5">
            <button
              type="button"
              onClick={playPrev}
              disabled={loading || atStart}
              aria-label="Previous station"
              title="Previous station ([)"
              className="player-btn hidden h-10 w-10 sm:inline-flex"
            >
              <SkipBack className="h-[18px] w-[18px]" />
            </button>

            <button
              type="button"
              onClick={togglePlay}
              aria-label={
                action === 'retry' ? 'Retry stream' : action === 'pause' ? 'Pause' : 'Play'
              }
              aria-pressed={action === 'pause'}
              title={
                action === 'retry'
                  ? 'Retry stream'
                  : action === 'pause'
                    ? 'Pause (Space)'
                    : 'Play (Space)'
              }
              className="player-btn player-btn--primary h-12 w-12 sm:h-13 sm:w-13"
            >
              {isBuffering || isReconnecting ? (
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
              title="Next station (])"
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
              title={`${surpriseLabel} (S)`}
              className="player-btn hidden h-10 w-10 md:inline-flex"
            >
              {randomLoading ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden="true" />
              ) : (
                <Dices className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Mobile secondary status + volume row */}
          <div className="col-span-3 row-start-2 -mt-0.5 flex items-center justify-between gap-3 sm:hidden">
            <span
              className={`inline-flex min-w-0 items-center gap-1.5 font-mono text-[10px] uppercase tracking-widest ${
                isPlaying || isOffline || isReconnecting ? 'text-fg' : 'text-fg-muted'
              }`}
              aria-live="polite"
            >
              {renderStatusIcon()}
              <span>{statusLabel}</span>
              {streamSummary && <span className="truncate text-fg-muted">· {streamSummary}</span>}
            </span>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
                aria-pressed={isMuted}
                className="player-btn h-8 w-8"
              >
                <VolumeIcon className="h-4 w-4" aria-hidden="true" />
              </button>
              <span className="inline-flex h-8 items-center">
                {volumeSlider('mobile', 'h-2 w-24 shrink-0')}
              </span>
              <button
                type="button"
                onClick={closePlayer}
                aria-label="Close player"
                title="Close player"
                className="player-btn player-btn--close h-8 w-8"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Secondary actions stay hidden below xl (available in the deck) so the station name fits */}
          {/* Right: Info toggle + Globe link + Utility actions + Volume + Expand Deck */}
          <div className="col-start-3 row-start-1 flex items-center justify-end gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={toggleDeckExpanded}
              aria-expanded={isDeckExpanded}
              aria-controls="now-playing-deck"
              aria-label={isDeckExpanded ? 'Hide station info' : 'Show station info'}
              title={isDeckExpanded ? 'Hide station info (E)' : 'Station info (E)'}
              className={`player-btn hidden h-10 w-10 xl:inline-flex ${isDeckExpanded ? 'player-btn--active' : ''}`}
            >
              <Info className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>

            {currentStation.country && (
              <Link
                to="/globe"
                search={{ country: currentStation.country }}
                aria-label={`Locate ${currentStation.country} on globe`}
                title={`Locate ${currentStation.country} on Globe`}
                className="player-btn hidden h-10 w-10 xl:inline-flex"
              >
                <Globe className="h-[18px] w-[18px]" aria-hidden="true" />
              </Link>
            )}

            {safeHomepageUrl && (
              <a
                href={safeHomepageUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${currentStation.name} homepage`}
                title="Open homepage"
                className="player-btn hidden h-10 w-10 xl:inline-flex"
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
              className="player-btn hidden h-10 w-10 xl:inline-flex"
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
              title={favorited ? 'Remove from favorites (F)' : 'Add to favorites (F)'}
              className={`player-btn hidden h-10 w-10 sm:inline-flex ${favorited ? 'player-btn--active' : ''}`}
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
              title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
              className="player-btn hidden h-10 w-10 sm:inline-flex"
            >
              <VolumeIcon className="h-[18px] w-[18px]" />
            </button>
            {volumeSlider('desktop', 'hidden h-1 w-20 md:block xl:w-24')}

            <button
              type="button"
              onClick={toggleDeckExpanded}
              aria-expanded={isDeckExpanded}
              aria-controls="now-playing-deck"
              aria-label={
                isDeckExpanded ? 'Collapse now playing details' : 'Expand now playing details'
              }
              title={isDeckExpanded ? 'Collapse details (E)' : 'Now playing details (E)'}
              className={`player-btn h-10 w-10 ${isDeckExpanded ? 'player-btn--active' : ''}`}
            >
              {isDeckExpanded ? (
                <ChevronDown className="h-[18px] w-[18px]" aria-hidden="true" />
              ) : (
                <ChevronUp className="h-[18px] w-[18px]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={closePlayer}
              aria-label="Close player"
              title="Close player"
              className="player-btn player-btn--close hidden ml-1 h-9 w-9 shrink-0 sm:inline-flex"
            >
              <X className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
