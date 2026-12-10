import { createFileRoute, notFound, useRouter } from '@tanstack/react-router'
import { CountryStations } from '@/features/stations/components/CountryStations'
import { buildCountryHead } from '@/features/stations/country-page'
import { fetchCountryPage } from '@/functions/stations.functions'

export const Route = createFileRoute('/countries/$code')({
  headers: () => ({
    'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=600',
  }),
  loader: async ({ params }) => {
    if (!/^[a-z]{2}$/i.test(params.code)) {
      throw notFound()
    }

    const result = await fetchCountryPage({ data: { code: params.code } })

    if (!result.ok && result.reason === 'not_found') {
      throw notFound()
    }

    return result
  },
  head: ({ loaderData }) =>
    loaderData?.ok
      ? buildCountryHead(loaderData)
      : { meta: [{ title: 'Country · Antenna' }, { name: 'robots', content: 'noindex' }] },
  component: CountryPage,
})

function CountryPage() {
  const result = Route.useLoaderData()
  const router = useRouter()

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

  // Keyed by country so loaded pages reset when moving between country pages.
  return <CountryStations key={result.country.code} {...result} />
}
