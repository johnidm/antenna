import { createFileRoute } from '@tanstack/react-router'
import { SITE_URL } from '@/config/meta'
import { AboutBio } from '@/features/about/components/AboutBio'
import { AboutFaq } from '@/features/about/components/AboutFaq'
import { AboutFooter } from '@/features/about/components/AboutFooter'
import { AboutHero } from '@/features/about/components/AboutHero'
import { ApiDocs } from '@/features/about/components/ApiDocs'
import { BuyMeCoffeeCard } from '@/features/about/components/BuyMeCoffeeCard'
import { ConnectSection } from '@/features/about/components/ConnectSection'
import { InspirationSection } from '@/features/about/components/InspirationSection'
import { StationCountCard } from '@/features/about/components/StationCountCard'
import { buildAboutFaq } from '@/features/about/faq'
import { fetchAboutData } from '@/functions/about.functions'

export const Route = createFileRoute('/about')({
  headers: () => ({
    'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
  }),
  head: ({ loaderData }) => ({
    meta: [
      { title: 'About · Antenna' },
      {
        name: 'description',
        content: 'Learn about Antenna — a radio streaming app built by Johni from Brazil.',
      },
    ],
    links: [{ rel: 'canonical', href: `${SITE_URL}/about` }],
    scripts: [
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: buildAboutFaq(loaderData?.count ?? 0).map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: { '@type': 'Answer', text: item.answer },
          })),
        }),
      },
    ],
  }),
  loader: () => fetchAboutData(),
  component: AboutPage,
})

function AboutPage() {
  const { count, version, year } = Route.useLoaderData()
  return (
    <main>
      <AboutHero />
      <StationCountCard count={count} />
      <AboutBio />
      <AboutFaq count={count} />
      <BuyMeCoffeeCard />
      <ConnectSection />
      <InspirationSection />
      <ApiDocs />
      <AboutFooter version={version} year={year} />
    </main>
  )
}
