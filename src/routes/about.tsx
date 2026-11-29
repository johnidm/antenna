import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { AboutBio } from '@/features/about/components/AboutBio'
import { AboutFooter } from '@/features/about/components/AboutFooter'
import { AboutHero } from '@/features/about/components/AboutHero'
import { ApiDocs } from '@/features/about/components/ApiDocs'
import { BuyMeCoffeeCard } from '@/features/about/components/BuyMeCoffeeCard'
import { ConnectSection } from '@/features/about/components/ConnectSection'
import { InspirationSection } from '@/features/about/components/InspirationSection'
import { StationCountCard } from '@/features/about/components/StationCountCard'
import { getStationCount } from '@/server/services/stations.service'
import pkg from '../../package.json' with { type: 'json' }

const getAboutData = createServerFn({ method: 'GET' }).handler(async () => {
  return {
    count: await getStationCount(),
    version: pkg.version,
    year: new Date().getUTCFullYear(),
  }
})

export const Route = createFileRoute('/about')({
  headers: () => ({
    'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
  }),
  head: () => ({
    meta: [
      { title: 'About · Antenna' },
      {
        name: 'description',
        content: 'Learn about Antenna — a radio streaming app built by Johni from Brazil.',
      },
    ],
  }),
  loader: () => getAboutData(),
  component: About,
})

function About() {
  const { count, version, year } = Route.useLoaderData()
  return (
    <main>
      <AboutHero />
      <StationCountCard count={count} />
      <AboutBio />
      <BuyMeCoffeeCard />
      <ConnectSection />
      <InspirationSection />
      <ApiDocs />
      <AboutFooter version={version} year={year} />
    </main>
  )
}
