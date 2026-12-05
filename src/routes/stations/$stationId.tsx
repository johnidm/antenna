import { createFileRoute, notFound, useRouter } from '@tanstack/react-router'
import { isValidStationId } from '@/domain/pagination'
import { buildStationShareUrl, resolveOgImageUrl, type Station } from '@/domain/station'
import { usePlayer } from '@/features/player/context/PlayerContext'
import { StationProfile } from '@/features/stations/components/StationProfile'
import { fetchStationProfile } from '@/server/functions/stations.fn'

export const Route = createFileRoute('/stations/$stationId')({
  headers: () => ({
    'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
  }),
  loader: async ({ params }) => {
    if (!isValidStationId(params.stationId)) {
      throw notFound()
    }

    const result = await fetchStationProfile({
      data: { id: params.stationId },
    })

    if (!result.ok && result.reason === 'not_found') {
      throw notFound()
    }

    return result
  },
  head: ({ loaderData }) => {
    if (!loaderData?.ok) {
      return {
        meta: [{ title: 'Station · Antenna' }],
      }
    }

    const { station } = loaderData
    const title = `${station.name} · Antenna`
    const locationPart = station.country ? ` from ${station.country}` : ''
    const description = `Listen live to ${station.name}${locationPart} on Antenna.`
    const image = resolveOgImageUrl(station.logoUrl)
    const url = buildStationShareUrl(station.id)

    return {
      meta: [
        { title },
        { name: 'description', content: description },
        { property: 'og:title', content: title },
        { property: 'og:description', content: description },
        { property: 'og:type', content: 'website' },
        { property: 'og:url', content: url },
        { property: 'og:image', content: image },
        { name: 'twitter:title', content: title },
        { name: 'twitter:description', content: description },
        { name: 'twitter:image', content: image },
      ],
    }
  },
  component: StationProfilePage,
})

function StationProfilePage() {
  const result = Route.useLoaderData()
  const router = useRouter()
  const { currentStation, playStation, setQueue } = usePlayer()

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
    setQueue([result.station, ...result.relatedStations], { hasMore: false })
    playStation(selected)
  }

  return (
    <StationProfile
      station={result.station}
      relatedStations={result.relatedStations}
      currentStationId={currentStation?.id ?? null}
      onPlayStation={handlePlayStation}
    />
  )
}
