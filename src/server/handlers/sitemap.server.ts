import { SITE_URL } from '@/config/meta'
import {
  buildCountryPageUrl,
  buildStationShareUrl,
  MIN_INDEXABLE_COUNTRY_STATIONS,
} from '@/domain/station'
import {
  countStations,
  getStationSlugsPage,
  listCountries,
} from '@/server/repositories/stations.server'

// Google allows up to 50,000 URLs per sitemap file. The catalog already holds
// tens of thousands of stations, so station URLs are split into chunks and
// referenced from a sitemap index to leave headroom for growth.
export const SITEMAP_CHUNK_SIZE = 10_000

const SITEMAP_HEADERS = {
  'Content-Type': 'application/xml; charset=utf-8',
  'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
} as const

interface StaticPage {
  path: string
  changefreq: string
  priority: string
}

const STATIC_PAGES: readonly StaticPage[] = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/countries', changefreq: 'weekly', priority: '0.8' },
  { path: '/globe', changefreq: 'weekly', priority: '0.6' },
  { path: '/about', changefreq: 'monthly', priority: '0.5' },
]

function pageLoc(path: string): string {
  // Keep the home URL identical to the canonical/og:url form (no trailing slash).
  return path === '/' ? SITE_URL : `${SITE_URL}${path}`
}

function xmlResponse(body: string): Response {
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n${body}\n`, {
    headers: SITEMAP_HEADERS,
  })
}

export async function handleSitemapIndexRequest(): Promise<Response> {
  const total = await countStations()
  const chunkCount = Math.max(1, Math.ceil(total / SITEMAP_CHUNK_SIZE))

  const entries = [
    `  <sitemap><loc>${SITE_URL}/sitemap-pages.xml</loc></sitemap>`,
    `  <sitemap><loc>${SITE_URL}/sitemap-countries.xml</loc></sitemap>`,
  ]
  for (let page = 0; page < chunkCount; page++) {
    entries.push(`  <sitemap><loc>${SITE_URL}/sitemap-stations.xml?page=${page}</loc></sitemap>`)
  }

  return xmlResponse(
    `<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</sitemapindex>`,
  )
}

export function handlePagesSitemapRequest(): Response {
  const urls = STATIC_PAGES.map(
    (page) =>
      `  <url><loc>${pageLoc(page.path)}</loc><changefreq>${page.changefreq}</changefreq><priority>${page.priority}</priority></url>`,
  )

  return xmlResponse(
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`,
  )
}

export async function handleCountriesSitemapRequest(): Promise<Response> {
  const urls = (await listCountries()).flatMap((country) =>
    country.code && country.stationCount >= MIN_INDEXABLE_COUNTRY_STATIONS
      ? [`  <url><loc>${buildCountryPageUrl(country.code)}</loc></url>`]
      : [],
  )

  return xmlResponse(
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`,
  )
}

export async function handleStationsSitemapRequest(url: URL): Promise<Response> {
  const rawPage = Number(url.searchParams.get('page') ?? '0')
  const page = Number.isInteger(rawPage) && rawPage >= 0 ? rawPage : 0

  const slugs = await getStationSlugsPage({
    limit: SITEMAP_CHUNK_SIZE,
    offset: page * SITEMAP_CHUNK_SIZE,
  })

  // buildStationShareUrl percent-encodes the slug, so no XML entity escaping is needed.
  const urls = slugs.map((slug) => `  <url><loc>${buildStationShareUrl({ slug })}</loc></url>`)

  return xmlResponse(
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`,
  )
}
