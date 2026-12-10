import { createFileRoute } from '@tanstack/react-router'
import { SITE_URL } from '@/config/meta'
import { CountriesDirectory } from '@/features/stations/components/CountriesDirectory'
import { useCountries } from '@/hooks/useCountries'

export const Route = createFileRoute('/countries/')({
  headers: () => ({
    'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
  }),
  head: () => ({
    meta: [
      { title: 'Countries · Antenna' },
      {
        name: 'description',
        content: 'Browse live radio stations by country across the world on Antenna.',
      },
    ],
    links: [{ rel: 'canonical', href: `${SITE_URL}/countries` }],
  }),
  component: CountriesPage,
})

function CountriesPage() {
  const countries = useCountries()

  return <CountriesDirectory countries={countries} />
}
