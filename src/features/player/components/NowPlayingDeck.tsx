import { Link } from '@tanstack/react-router'
import {
  Check,
  ChevronDown,
  Copy,
  Dices,
  ExternalLink,
  Flag,
  Globe,
  Heart,
  Loader2,
  Music,
  Radio,
  Share2,
  SkipBack,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  COUNTRY_GEO_META,
  calculateCountryDistanceKm,
  formatCoordinates,
  formatDistanceKm,
} from '@/domain/geo'
import {
  formatChannels,
  formatNowPlaying,
  formatSampleRate,
  type NowPlaying,
  type StreamInfo,
} from '@/domain/now-playing'
import { type Station, toSafeHttpUrl } from '@/domain/station'
import { AudioVisualizer, type VisualizerStyle } from '@/features/player/components/AudioVisualizer'
import type { VisualizerMode } from '@/features/player/hooks/useAudioAnalyser'
import type { NowPlayingHistoryEntry } from '@/features/player/hooks/useNowPlaying'

type NowPlayingDeckProps = {
  station: Station
  nowPlaying: NowPlaying | null
  streamInfo: StreamInfo | null
  trackHistory: readonly NowPlayingHistoryEntry[]
  userCountryCode: string | null
  isPlaying: boolean
  isBuffering: boolean
  isMuted: boolean
  volume: number
  visualizerMode: VisualizerMode
  readFrequencyData: (target: Uint8Array<ArrayBuffer>) => boolean
  readTimeDomainData: (target: Uint8Array<ArrayBuffer>) => boolean
  favorited: boolean
  copiedStationLink: boolean
  canPrev: boolean
  randomLoading: boolean
  onToggleFavorite: () => void
  onShareStation: () => void
  onPlayPrev: () => void
  onPlayRandom: () => void
  onReportStation?: () => void
  onClose: () => void
}

function formatLanguage(language: string | null): string | null {
  if (!language) return null
  const trimmed = language.trim()
  if (!trimmed) return null
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}

export function NowPlayingDeck({
  station,
  nowPlaying,
  streamInfo,
  trackHistory,
  userCountryCode,
  isPlaying,
  isBuffering,
  isMuted,
  volume,
  visualizerMode,
  readFrequencyData,
  readTimeDomainData,
  favorited,
  copiedStationLink,
  canPrev,
  randomLoading,
  onToggleFavorite,
  onShareStation,
  onPlayPrev,
  onPlayRandom,
  onReportStation,
  onClose,
}: NowPlayingDeckProps) {
  const [visualizerStyle, setVisualizerStyle] = useState<VisualizerStyle>('spectrum')
  const [copiedTrack, setCopiedTrack] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const trackLabel = nowPlaying ? formatNowPlaying(nowPlaying) : null

  const handleCopyTrack = useCallback(async () => {
    if (!trackLabel || typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return
    try {
      await navigator.clipboard.writeText(trackLabel)
      setCopiedTrack(true)
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => {
        setCopiedTrack(false)
        copyTimerRef.current = null
      }, 2000)
    } catch {
      // Clipboard write may fail in restricted contexts
    }
  }, [trackLabel])

  const stationCode = station.countryCode?.trim().toUpperCase() ?? null
  const geoMeta = stationCode ? COUNTRY_GEO_META[stationCode] : undefined
  const distanceKm = calculateCountryDistanceKm(userCountryCode, stationCode)
  const formattedLanguage = formatLanguage(station.language)
  const safeHomepageUrl = toSafeHttpUrl(station.homepageUrl)

  const telemetryBadges: string[] = []
  if (streamInfo?.codec) telemetryBadges.push(streamInfo.codec)
  if (streamInfo?.bitrateKbps) telemetryBadges.push(`${streamInfo.bitrateKbps} kbps`)
  if (streamInfo?.sampleRateHz) telemetryBadges.push(formatSampleRate(streamInfo.sampleRateHz))
  if (streamInfo?.channels) telemetryBadges.push(formatChannels(streamInfo.channels))
  if (formattedLanguage) telemetryBadges.push(formattedLanguage)
  if (
    streamInfo?.genre &&
    !station.tags.some((t) => t.toLowerCase() === streamInfo.genre?.toLowerCase())
  ) {
    telemetryBadges.push(streamInfo.genre)
  }

  const mobileGeoParts: string[] = []
  if (station.country) mobileGeoParts.push(station.country)
  if (distanceKm !== null) mobileGeoParts.push(`${formatDistanceKm(distanceKm)} away`)

  const geoParts: string[] = []
  if (station.country) geoParts.push(station.country)
  if (geoMeta) geoParts.push(formatCoordinates(geoMeta.lon, geoMeta.lat))
  if (distanceKm !== null) geoParts.push(`${formatDistanceKm(distanceKm)} away`)

  const previousTracks = trackHistory.slice(1, 5)
  const hasBroadcastDescription = Boolean(
    streamInfo?.description && streamInfo.description.toLowerCase() !== station.name.toLowerCase(),
  )

  return (
    <section
      id="now-playing-deck"
      aria-label="Now playing details"
      className="now-playing-deck max-h-[calc(100dvh-var(--header-height)-var(--player-height)-1.5rem)] overflow-y-auto border-b border-border bg-surface/60 px-3 py-3.5 sm:px-6 sm:py-4"
    >
      {/* Top Row: Station geo identity + Locate on Globe + Collapse */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <Radio className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
            <Link
              to="/stations/$stationId"
              params={{ stationId: station.id }}
              className="min-w-0 truncate font-mono text-sm font-semibold tracking-tight text-fg underline-offset-4 hover:underline focus-visible:underline focus-visible:outline-none"
            >
              {station.name}
            </Link>
            {stationCode && (
              <span className="shrink-0 rounded-sm border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-fg-muted">
                {stationCode}
              </span>
            )}
          </div>
          {mobileGeoParts.length > 0 && (
            <p className="mt-0.5 truncate font-mono text-[11px] text-fg-muted sm:hidden">
              {mobileGeoParts.join(' · ')}
            </p>
          )}
          {geoParts.length > 0 && (
            <p className="mt-0.5 hidden truncate font-mono text-[11px] text-fg-muted sm:block">
              {geoParts.join(' · ')}
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {station.country && (
            <Link
              to="/globe"
              search={{ country: station.country }}
              title={`Locate ${station.country} on the Radio Globe`}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 font-mono text-[11px] text-fg transition-colors hover:border-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
            >
              <Globe className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">Locate on Globe</span>
              <span className="sm:hidden">Globe</span>
            </Link>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="Collapse now playing details"
            title="Collapse (Esc)"
            className="player-btn h-8 w-8 border border-border bg-surface"
          >
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Live ICY Track & Artist Display */}
      {isPlaying && nowPlaying && (
        <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-3 py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface-2 text-fg">
              <Music className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p
                className="truncate text-sm font-semibold leading-snug text-fg"
                title={nowPlaying.title}
              >
                {nowPlaying.title}
              </p>
              {nowPlaying.artist && (
                <p className="truncate font-mono text-xs text-fg-muted" title={nowPlaying.artist}>
                  {nowPlaying.artist}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              void handleCopyTrack()
            }}
            aria-label={`Copy track ${trackLabel ?? ''}`}
            aria-live="polite"
            title={copiedTrack ? 'Track copied' : 'Copy track name'}
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2.5 font-mono text-[11px] text-fg-muted transition-colors hover:border-fg hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fg/35"
          >
            {copiedTrack ? (
              <>
                <Check className="h-3.5 w-3.5 text-fg" aria-hidden="true" />
                <span className="hidden text-fg sm:inline">Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Copy track</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Audio Visualizer */}
      <div className="mt-3">
        <AudioVisualizer
          variant="deck"
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          isMuted={isMuted}
          volume={volume}
          visualizerMode={visualizerMode}
          readFrequencyData={readFrequencyData}
          readTimeDomainData={readTimeDomainData}
          styleMode={visualizerStyle}
          onStyleModeChange={setVisualizerStyle}
        />
      </div>

      {/* Broadcast Transmission Telemetry & Tags */}
      {(telemetryBadges.length > 0 || station.tags.length > 0 || hasBroadcastDescription) && (
        <div className="mt-3 flex flex-col gap-2">
          {(telemetryBadges.length > 0 || station.tags.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5">
              {telemetryBadges.map((badge) => (
                <span
                  key={badge}
                  className="inline-flex items-center rounded-sm border border-border bg-surface-2 px-2 py-0.5 font-mono text-[10px] font-medium uppercase tracking-wider text-fg"
                >
                  {badge}
                </span>
              ))}
              {station.tags.slice(0, 4).map((tag) => (
                <Link
                  key={tag}
                  to="/"
                  search={{ tag }}
                  className="inline-flex items-center rounded-sm border border-border bg-surface px-2 py-0.5 font-mono text-[10px] text-fg-muted transition-colors hover:border-fg hover:text-fg"
                >
                  #{tag}
                </Link>
              ))}
            </div>
          )}

          {hasBroadcastDescription && streamInfo?.description && (
            <p className="line-clamp-2 text-xs text-fg-muted">{streamInfo.description}</p>
          )}
        </div>
      )}

      {/* Session ICY Track History */}
      {previousTracks.length > 0 && (
        <div className="mt-2.5 flex items-baseline gap-2 border-t border-border/70 pt-2.5 font-mono text-[11px] text-fg-muted">
          <span className="shrink-0 uppercase tracking-wider">Earlier</span>
          <p className="min-w-0 flex-1 truncate">
            {previousTracks.map((entry) => formatNowPlaying(entry.track)).join(' · ')}
          </p>
        </div>
      )}

      {/* Mobile utility actions + Desktop keyboard shortcut hints */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border/70 pt-2.5">
        <div className="flex flex-wrap items-center gap-1.5 sm:hidden">
          <button
            type="button"
            onClick={onPlayPrev}
            disabled={!canPrev}
            aria-label="Previous station"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-fg disabled:cursor-not-allowed disabled:opacity-40"
          >
            <SkipBack className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onPlayRandom}
            disabled={randomLoading}
            aria-label="Surprise me"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-md border border-border bg-surface text-fg disabled:cursor-wait disabled:opacity-50"
          >
            {randomLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Dices className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={onToggleFavorite}
            aria-pressed={favorited}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 font-mono text-xs text-fg"
          >
            <Heart
              className="h-3.5 w-3.5"
              fill={favorited ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            {favorited ? 'Saved' : 'Save'}
          </button>
          <button
            type="button"
            onClick={onShareStation}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 font-mono text-xs text-fg"
          >
            {copiedStationLink ? (
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {copiedStationLink ? 'Copied' : 'Share'}
          </button>
          {safeHomepageUrl && (
            <a
              href={safeHomepageUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 font-mono text-xs text-fg"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Site
            </a>
          )}
          {onReportStation && (
            <button
              type="button"
              onClick={onReportStation}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 font-mono text-xs text-fg"
            >
              <Flag className="h-3.5 w-3.5" aria-hidden="true" />
              Report
            </button>
          )}
          <Link
            to="/stations/$stationId"
            params={{ stationId: station.id }}
            className="inline-flex h-9 items-center rounded-md border border-border bg-surface px-2.5 font-mono text-xs text-fg-muted transition-colors hover:border-fg hover:text-fg"
          >
            Station page
          </Link>
        </div>

        <p className="hidden font-mono text-[10px] tracking-wide text-fg-muted sm:block">
          <kbd className="rounded-xs border border-border bg-surface-2 px-1 py-0.5 text-fg">
            Space
          </kbd>{' '}
          Play ·{' '}
          <kbd className="rounded-xs border border-border bg-surface-2 px-1 py-0.5 text-fg">M</kbd>{' '}
          Mute ·{' '}
          <kbd className="rounded-xs border border-border bg-surface-2 px-1 py-0.5 text-fg">[</kbd>{' '}
          <kbd className="rounded-xs border border-border bg-surface-2 px-1 py-0.5 text-fg">]</kbd>{' '}
          Prev/Next ·{' '}
          <kbd className="rounded-xs border border-border bg-surface-2 px-1 py-0.5 text-fg">S</kbd>{' '}
          Surprise ·{' '}
          <kbd className="rounded-xs border border-border bg-surface-2 px-1 py-0.5 text-fg">F</kbd>{' '}
          Favorite ·{' '}
          <kbd className="rounded-xs border border-border bg-surface-2 px-1 py-0.5 text-fg">E</kbd>{' '}
          Details
        </p>

        <div className="hidden items-center gap-3 sm:flex">
          {onReportStation && (
            <button
              type="button"
              onClick={onReportStation}
              className="inline-flex cursor-pointer items-center gap-1.5 font-mono text-[11px] text-fg-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
            >
              <Flag className="h-3 w-3" aria-hidden="true" />
              Report issue
            </button>
          )}
          <Link
            to="/stations/$stationId"
            params={{ stationId: station.id }}
            className="font-mono text-[11px] text-fg-muted underline-offset-4 transition-colors hover:text-fg hover:underline"
          >
            Station page
          </Link>
        </div>
      </div>
    </section>
  )
}
