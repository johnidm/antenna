import { createFileRoute } from '@tanstack/react-router'
import { CountriesDirectory } from '@/features/stations/components/CountriesDirectory'
import { useCountries } from '@/features/stations/useCountries'

export const Route = createFileRoute('/countries')({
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
  }),
  component: CountriesPage,
})

function CountriesPage() {
  const countries = useCountries()

  return <CountriesDirectory countries={countries} />
}
