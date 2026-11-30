import { Link } from '@tanstack/react-router'
import { ArrowLeft, Check, ExternalLink, Heart, Play, Radio, Share2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { type Station, toSafeHttpUrl } from '@/domain/station'
import { useFavorites } from '@/features/favorites/useFavorites'
import { StationAvatar } from '@/features/stations/components/StationAvatar'
import { StationCard } from '@/features/stations/components/StationCard'

type StationProfileProps = {
  station: Station
  relatedStations: Station[]
  currentStationId: string | null
  onPlayStation: (station: Station) => void
}

function getSafeStreamHost(streamUrl: string | null): string | null {
  const safe = toSafeHttpUrl(streamUrl)
  if (!safe) return null
  try {
    return new URL(safe).hostname
  } catch {
    return null
  }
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
  onPlayStation,
}: StationProfileProps) {
  const { isFavorite, toggleFavorite } = useFavorites()
  const [copied, setCopied] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const isPlayable = Boolean(station.streamUrl)
  const isActive = currentStationId === station.id
  const favorited = isFavorite(station.id)
  const safeHomepageUrl = toSafeHttpUrl(station.homepageUrl)
  const streamHost = getSafeStreamHost(station.streamUrl)
  const formattedLanguage = formatLanguage(station.language)
  const subtitle = [station.country, formattedLanguage].filter(Boolean).join(' · ')

  const handleCopyLink = async () => {
    if (typeof window === 'undefined') return
    const url = window.location.href
    try {
      await navigator.clipboard?.writeText(url)
      setCopied(true)
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 2000)
    } catch {
      // Clipboard API unavailable or denied — fail silently
    }
  }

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
            {isActive && (
              <span className="absolute -right-1.5 -top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-surface">
                <span className="live-dot h-2.5 w-2.5 rounded-full bg-fg" />
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <p className="mb-2 inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.25em] text-fg-muted">
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  isActive ? 'live-dot bg-fg' : isPlayable ? 'bg-fg/60' : 'bg-border'
                }`}
              />
              {isActive ? 'Now playing' : isPlayable ? 'Live stream' : 'Offline'}
            </p>

            <h1 className="break-words font-mono text-2xl font-semibold tracking-tight text-fg sm:text-3xl lg:text-4xl">
              {station.name}
            </h1>

            {subtitle && <p className="mt-2 font-mono text-sm text-fg-muted">{subtitle}</p>}

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => onPlayStation(station)}
                disabled={!isPlayable}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm bg-fg px-4 font-mono text-xs uppercase tracking-widest text-bg transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isActive ? (
                  <>
                    <Radio className="h-4 w-4" aria-hidden="true" />
                    Now playing
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" fill="currentColor" aria-hidden="true" />
                    {isPlayable ? 'Listen live' : 'Stream unavailable'}
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => toggleFavorite(station)}
                aria-pressed={favorited}
                aria-label={favorited ? 'Remove from favorites' : 'Add to favorites'}
                className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm border px-3.5 font-mono text-xs uppercase tracking-widest transition-colors ${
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
                  void handleCopyLink()
                }}
                aria-live="polite"
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-sm border border-border px-3.5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg"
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
                  className="inline-flex h-10 items-center gap-2 rounded-sm border border-border px-3.5 font-mono text-xs uppercase tracking-widest text-fg-muted transition-colors hover:border-fg hover:text-fg"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  Website
                </a>
              )}
            </div>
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
                <span>{streamHost ?? 'Live audio stream'}</span>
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
                    className="inline-flex items-center rounded-sm border border-border bg-surface-2 px-2.5 py-1 font-mono text-xs text-fg-muted transition-colors hover:border-fg hover:text-fg"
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
            <span className="font-mono text-[11px] uppercase tracking-widest text-fg-muted">
              {relatedStations.length.toString().padStart(2, '0')} shown
            </span>
          </header>

          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-5 lg:grid-cols-4">
            {relatedStations.map((related) => (
              <StationCard
                key={related.id}
                station={related}
                isActive={currentStationId === related.id}
                onSelect={onPlayStation}
              />
            ))}
          </ul>
        </section>
      )}
    </main>
  )
}
