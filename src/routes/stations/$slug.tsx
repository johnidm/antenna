import { createFileRoute, notFound, redirect, useRouter } from '@tanstack/react-router'
import {
  buildStationShareUrl,
  isValidStationKey,
  resolveOgImageUrl,
  type Station,
} from '@/domain/station'
import { usePlayer } from '@/features/player/PlayerContext'
import { StationProfile } from '@/features/stations/components/StationProfile'
import { fetchStationProfile } from '@/functions/stations.functions'
import { toJsonLd } from '@/lib/json-ld'

export const Route = createFileRoute('/stations/$slug')({
  headers: () => ({
    'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
  }),
  loader: async ({ params }) => {
    if (!isValidStationKey(params.slug)) {
      throw notFound()
    }

    const result = await fetchStationProfile({
      data: { key: params.slug },
    })

    if (!result.ok && result.reason === 'not_found') {
      throw notFound()
    }

    // Legacy `/stations/<id>` links (and old favorites) land here: send them to
    // the canonical slug URL so search engines consolidate on it.
    if (result.ok && result.station.slug !== params.slug) {
      throw redirect({
        to: '/stations/$slug',
        params: { slug: result.station.slug },
        statusCode: 301,
      })
    }

    return result
  },
  head: ({ loaderData }) => {
    if (!loaderData?.ok) {
      return {
        meta: [{ title: 'Station · Antenna' }, { name: 'robots', content: 'noindex' }],
      }
    }

    const { station } = loaderData
    const title = `${station.name} · Antenna`
    const locationPart = station.country ? ` from ${station.country}` : ''
    const description = `Listen live to ${station.name}${locationPart} on Antenna.`
    const image = resolveOgImageUrl(station.logoUrl)
    const url = buildStationShareUrl(station)

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { name: 'robots', content: 'index, follow' },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'music.radio_station' },
        { property: 'og:url', content: url },
        { property: 'og:image', content: image },
        { property: 'og:site_name', content: 'Antenna' },
        { name: 'twitter:card', content: 'summary' },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
        { name: 'twitter:image', content: image },
      ],
      links: [{ rel: 'canonical', href: url }],
      scripts: [
        {
          type: 'application/ld+json',
          children: toJsonLd({
            '@context': 'https://schema.org',
            '@type': 'RadioStation',
            name: station.name,
            url,
            ...(station.logoUrl ? { image: resolveOgImageUrl(station.logoUrl) } : {}),
            ...(station.streamUrl
              ? {
                  potentialAction: {
                    '@type': 'ListenAction',
                    target: station.streamUrl,
                  },
                }
              : {}),
            ...(station.country ? { areaServed: station.country } : {}),
            ...(station.language ? { inLanguage: station.language } : {}),
          }),
        },
      ],
    }
  },
  component: StationProfilePage,
})

function StationProfilePage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const { currentStation, nowPlaying, streamInfo, isPlaying, playOrPause, adoptQueue } = usePlayer()

  if (!result.ok) {
    return (
      <main className="py-10">
        <div className="flex flex-col items-start gap-4 rounded-md border border-border bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
          <p className="font-mono text-xs text-fg-muted">{result.error}</p>
          <button
            type="button"
            onClick={() => {
              void router.invalidate()
            }}
            className="rounded-sm border border-border px-3 py-1.5 font-mono text-xs uppercase tracking-widest text-fg transition-colors hover:border-fg"
          >
            Retry
          </button>
        </div>
      </main>
    )
  }

  const handlePlayStation = (selected: Station) => {
    playOrPause(selected, () => {
      adoptQueue({ items: [result.station, ...result.relatedStations], hasMore: false })
    })
  }

  return (
    <StationProfile
      station={result.station}
      relatedStations={result.relatedStations}
      currentStationId={currentStation?.id ?? null}
      nowPlaying={isPlaying && currentStation?.id === result.station.id ? nowPlaying : null}
      streamInfo={currentStation?.id === result.station.id ? streamInfo : null}
      onPlayStation={handlePlayStation}
    />
  )
}
