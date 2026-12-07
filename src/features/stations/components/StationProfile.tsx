import { Link } from '@tanstack/react-router'
import {
  ArrowLeft,
  Check,
  ExternalLink,
  Flag,
  Globe,
  Heart,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCw,
  Share2,
  WifiOff,
} from 'lucide-react'
import {
  formatChannels,
  formatNowPlaying,
  formatSampleRate,
  formatStreamSummary,
  type NowPlaying,
  type StreamInfo,
} from '@/domain/now-playing'
import { getSafeHttpHost, type Station, toSafeHttpUrl } from '@/domain/station'
import { useOptionalCommunityDialog } from '@/features/community/CommunityDialogContext'
import { useFavorites } from '@/features/favorites/useFavorites'
import { useStationStreamStatus } from '@/features/player/hooks/useStreamStatus'
import { getStreamFailureMessage } from '@/features/player/stream-status-store'
import { StationAvatar } from '@/features/stations/components/StationAvatar'
import { StationCard } from '@/features/stations/components/StationCard'
import { useShareStation } from '@/features/stations/useShareStation'

type StationProfileProps = {
  station: Station
  relatedStations: Station[]
  currentStationId: string | null
  nowPlaying?: NowPlaying | null
  streamInfo?: StreamInfo | null
  onPlayStation: (station: Station) => void
}

function formatLanguage(language: string | null): string | null {
  if (!language) return null
  const trimmed = language.trim()
  if (!trimmed) return null
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
}

export function StationProfile({
  station,
  relatedStations,
  currentStationId,
  nowPlaying = null,
  streamInfo = null,
  onPlayStation,
}: StationProfileProps) {
  const { isFavorite, toggleFavorite } = useFavorites()
  const { copied, share } = useShareStation()
  const communityDialog = useOptionalCommunityDialog()

  const isPlayable = Boolean(station.streamUrl)
  const { status, failureReason } = useStationStreamStatus(station.id, isPlayable)
  const isOnline = isPlayable && status === 'online'
  const isBuffering = isPlayable && status === 'buffering'
  const isDetectedOffline = isPlayable && status === 'offline'
  const isActive =
    isOnline || (currentStationId === station.id && isPlayable && status !== 'offline')
  const favorited = isFavorite(station.id)
  const safeHomepageUrl = toSafeHttpUrl(station.homepageUrl)
  const streamHost = getSafeHttpHost(station.streamUrl)
  const formattedLanguage = formatLanguage(station.language)
  const subtitle = [station.country, formattedLanguage].filter(Boolean).join(' · ')
  const streamSummary = formatStreamSummary(streamInfo)
  const streamMetaExtras = [
    streamSummary,
    streamInfo?.sampleRateHz ? formatSampleRate(streamInfo.sampleRateHz) : null,
    streamInfo?.channels ? formatChannels(streamInfo.channels) : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <main>
      <nav
        aria-label="Breadcrumb"
        className="mb-6 flex flex-wrap items-center gap-2 font-mono text-xs text-fg-muted"
      >
        <Link
          to="/"
          search={{}}
          className="inline-flex items-center gap-1.5 transition-colors hover:text-fg"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All stations
        </Link>
        {station.country && (
          <>
            <span aria-hidden="true">/</span>
            <Link
              to="/"
              search={{ country: station.country }}
              className="truncate transition-colors hover:text-fg"
            >
              {station.country}
            </Link>
          </>
        )}
      </nav>

      <section className="rounded-md border border-border bg-surface p-5 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center">
          <div className="relative w-fit">
            <StationAvatar
              stationId={station.id}
              stationName={station.name}
              logoUrl={station.logoUrl}
              variant="profile"
            />
            {isOnline && (
              <span className="absolute -right-1.5 -top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-surface">
                <span className="live-dot h-2.5 w-2.5 rounded-full bg-fg" />
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p
              className="mb-2 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.25em] text-fg-muted"
              aria-live="polite"
            >
              {isOnline ? (
                <>
                  <span aria-hidden="true" className="live-dot h-2 w-2 rounded-full bg-fg" />
                  <span className="text-fg">Online · Now playing</span>
                </>
              ) : isBuffering ? (
                <>
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Buffering
                </>
              ) : !isPlayable || isDetectedOffline ? (
                <>
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                  Offline
                </>
              ) : (
                <>
                  <span aria-hidden="true" className="h-2 w-2 rounded-full bg-fg/60" />
                  {isActive ? 'Ready' : 'Live stream'}
                </>
              )}
            </p>

            <h1 className="break-words font-mono text-2xl font-semibold tracking-tight text-fg sm:text-3xl lg:text-4xl">
              {station.name}
            </h1>

            {subtitle && <p className="mt-2 font-mono text-sm text-fg-muted">{subtitle}</p>}

            {isOnline && nowPlaying && (
              <p
                className="mt-2.5 inline-flex max-w-full items-center gap-2 rounded-sm border border-border bg-surface-2 px-2.5 py-1 font-mono text-xs text-fg"
                title={nowPlaying.raw}
              >
                <Music className="h-3.5 w-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
                <span className="truncate">{formatNowPlaying(nowPlaying)}</span>
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onPlayStation(station)}
                disabled={!isPlayable}
                aria-pressed={isOnline || isBuffering}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-sm bg-fg px-4 font-mono text-xs uppercase tracking-widest text-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 sm:h-10"
              >
                {!isPlayable ? (
                  <>
                    <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                    Stream unavailable
                  </>
                ) : isOnline ? (
                  <>
                    <Pause className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                    Pause
                  </>
                ) : isBuffering ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Connecting...
                  </>
                ) : isDetectedOffline ? (
                  <>
                    <RotateCw className="h-4 w-4" aria-hidden="true" />
                    Retry stream
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                    Listen live
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => toggleFavorite(station)}
                aria-pressed={favorited}
                aria-label={favorited ? 'Remove from favorites' : 'Add to favorites'}
                className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-sm border px-3.5 font-mono text-xs uppercase tracking-widest transition-colors sm:h-10 ${
                  favorited
                    ? 'border-fg bg-surface-2 text-fg'
                    : 'border-border text-fg-muted hover:border-fg hover:text-fg'
                }`}
              >
                <Heart
                  className="h-4 w-4"
                  fill={favorited ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                {favorited ? 'Favorited' : 'Favorite'}
              </button>

              <button
                type="button"
                onClick={() => {
                  void share(station)
                }}
                aria-live="polite"
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-sm border border-border px-3.5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg sm:h-10"
              >
                {copied ? (
                  <>
                    <Check className="h-4 w-4 text-fg" aria-hidden="true" />
                    Copied
                  </>
                ) : (
                  <>
                    <Share2 className="h-4 w-4" aria-hidden="true" />
                    Copy link
                  </>
                )}
              </button>

              {safeHomepageUrl && (
                <a
                  href={safeHomepageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 items-center gap-2 rounded-sm border border-border px-3.5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg sm:h-10"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Website
                </a>
              )}

              <button
                type="button"
                onClick={() =>
                  communityDialog?.openReportDialog(
                    station,
                    isDetectedOffline ? 'stream_unavailable' : undefined,
                  )
                }
                aria-label={`Report ${station.name}`}
                className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-sm border border-border px-3.5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg sm:h-10"
              >
                <Flag className="h-4 w-4" aria-hidden="true" />
                Report
              </button>
            </div>

            {isDetectedOffline && (
              <div
                role="status"
                aria-live="polite"
                className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-border bg-surface-2 px-3 py-2 font-mono text-xs text-fg-muted"
              >
                <p className="flex min-w-0 items-center gap-2">
                  <WifiOff className="h-3.5 w-3.5 shrink-0 text-fg" aria-hidden="true" />
                  <span>
                    Stream offline ({getStreamFailureMessage(failureReason)}). Try retrying
                    {safeHomepageUrl ? ', opening the station website,' : ''}
                    {relatedStations.length > 0 ? ' or pick a related station below.' : '.'}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={() => communityDialog?.openReportDialog(station, 'stream_unavailable')}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-sm border border-border bg-surface px-2.5 py-1 font-mono text-[10px] uppercase tracking-widest text-fg transition-colors hover:border-fg"
                >
                  <Flag className="h-3 w-3" aria-hidden="true" />
                  Report issue
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="mt-6 rounded-md border border-border bg-surface p-5 sm:p-6">
        <h2 className="mb-4 font-mono text-[11px] uppercase tracking-[0.25em] text-fg-muted">
          Broadcast Details
        </h2>

        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <dt className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
              Country
            </dt>
            <dd className="mt-1 flex items-center gap-2 text-sm text-fg">
              {station.country ? (
                <Link
                  to="/"
                  search={{ country: station.country }}
                  className="underline-offset-4 hover:underline"
                >
                  {station.country}
                </Link>
              ) : (
                <span className="text-fg-muted">Unknown</span>
              )}
              {station.countryCode && (
                <span className="rounded-sm border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-fg-muted">
                  {station.countryCode}
                </span>
              )}
              {station.country && (
                <Link
                  to="/globe"
                  search={{ country: station.country }}
                  title={`View ${station.country} on the Radio Globe`}
                  className="inline-flex items-center gap-1 rounded-sm border border-border px-1.5 py-0.5 font-mono text-[10px] text-fg-muted transition-colors hover:border-fg hover:text-fg"
                >
                  <Globe className="h-3 w-3" aria-hidden="true" />
                  Globe
                </Link>
              )}
            </dd>
          </div>

          <div>
            <dt className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
              Language
            </dt>
            <dd className="mt-1 text-sm text-fg">
              {formattedLanguage ?? <span className="text-fg-muted">Not specified</span>}
            </dd>
          </div>

          <div>
            <dt className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
              Stream
            </dt>
            <dd className="mt-1 truncate font-mono text-xs text-fg">
              {isPlayable ? (
                <span>
                  {streamMetaExtras
                    ? `${streamMetaExtras}${streamHost ? ` · ${streamHost}` : ''}`
                    : (streamHost ?? 'Live audio stream')}
                </span>
              ) : (
                <span className="text-fg-muted">Unavailable</span>
              )}
            </dd>
          </div>
        </dl>

        {station.tags.length > 0 && (
          <div className="mt-6 border-t border-border pt-5">
            <h3 className="mb-3 font-mono text-[11px] uppercase tracking-widest text-fg-muted">
              Tags
            </h3>
            <ul className="flex flex-wrap gap-2">
              {station.tags.map((tag) => (
                <li key={tag}>
                  <Link
                    to="/"
                    search={{ tag }}
                    className="inline-flex items-center rounded-sm border border-border bg-surface-2 px-3 py-2 font-mono text-xs text-fg-muted transition-colors hover:border-fg hover:text-fg sm:py-1.5"
                  >
                    #{tag}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {relatedStations.length > 0 && (
        <section className="mt-10">
          <header className="mb-3 flex items-end justify-between gap-4 sm:mb-4">
            <h2 className="font-mono text-base font-semibold tracking-tight text-fg sm:text-lg">
              Related Stations
            </h2>
          </header>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
            {relatedStations.map((related) => (
              <StationCard key={related.id} station={related} onSelect={onPlayStation} />
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
