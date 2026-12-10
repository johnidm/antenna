import { createFileRoute } from '@tanstack/react-router'
import { SITE_URL } from '@/config/meta'
import { RadioGlobeView } from '@/features/globe/components/RadioGlobeView'
import { type GlobeSearch, parseGlobeSearch } from '@/features/globe/search'
import { useCountries } from '@/hooks/useCountries'

export const Route = createFileRoute('/globe')({
  validateSearch: (search: Record<string, unknown>): GlobeSearch => parseGlobeSearch(search),
  headers: () => ({
    'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
  }),
  head: () => ({
    meta: [
      { title: 'Globe · Antenna' },
      {
        name: 'description',
        content:
          'Spin the interactive radio globe to explore live stations by country and region on Antenna.',
      },
    ],
    links: [{ rel: 'canonical', href: `${SITE_URL}/globe` }],
  }),
  component: GlobePage,
})

function GlobePage() {
  const { country, region } = Route.useSearch()
  const countries = useCountries()

  return (
    <RadioGlobeView
      countries={countries}
      initialCountryParam={country}
      initialRegionParam={region}
    />
  )
}
