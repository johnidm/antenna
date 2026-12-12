import { OG_IMAGE_URL, SITE_URL } from '@/config/meta'
import { POPULAR_GENRES } from '@/domain/genres'
import {
  buildCountryPageUrl,
  buildStationShareUrl,
  type CountrySummary,
  type GenreCount,
  MIN_INDEXABLE_COUNTRY_STATIONS,
  type Station,
} from '@/domain/station'
import type { StationsSearch } from '@/features/stations/browse-view'
import { toJsonLd } from '@/lib/json-ld'

export type CountryPageData = {
  country: CountrySummary
  stations: Station[]
  topGenres: GenreCount[]
}

export function getGenreLabel(tag: string): string {
  return POPULAR_GENRES.find((genre) => genre.tag === tag)?.label ?? tag
}

function formatStationCount(count: number): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'station' : 'stations'}`
}

function formatList(items: string[]): string {
  return new Intl.ListFormat('en-US', { type: 'conjunction' }).format(items)
}

export function buildCountryIntro(country: CountrySummary, topGenres: GenreCount[]): string {
  const base = `Antenna lists ${formatStationCount(country.stationCount)} from ${country.name}, free to play with no account.`
  if (topGenres.length === 0) return base

  const genres = topGenres
    .slice(0, 3)
    .map((genre) => `${getGenreLabel(genre.tag)} (${genre.stationCount.toLocaleString('en-US')})`)

  return `${base} Popular genres here include ${formatList(genres)}.`
}

function buildCountryDescription(country: CountrySummary, topGenres: GenreCount[]): string {
  const genres = topGenres.slice(0, 3).map((genre) => getGenreLabel(genre.tag))
  const genrePart = genres.length > 0 ? ` ${formatList(genres)} and more.` : ''
  return `Stream ${formatStationCount(country.stationCount)} from ${country.name} free on Antenna.${genrePart}`
}

export function buildCountryHead({ country, stations, topGenres }: CountryPageData) {
  const title = `Radio Stations in ${country.name}: Listen Live · Antenna`
  const description = buildCountryDescription(country, topGenres)
  const url = buildCountryPageUrl(country.code ?? '')
  const indexable = country.stationCount >= MIN_INDEXABLE_COUNTRY_STATIONS

  return {
    meta: [
      { title },
      { name: 'description', content: description },
      { name: 'robots', content: indexable ? 'index, follow' : 'noindex, follow' },
      { property: 'og:title', content: title },
      { property: 'og:description', content: description },
      { property: 'og:url', content: url },
      { property: 'og:image', content: OG_IMAGE_URL },
      { name: 'twitter:title', content: title },
      { name: 'twitter:description', content: description },
    ],
    // A canonical on a noindex page sends conflicting signals, so thin pages get none.
    links: indexable ? [{ rel: 'canonical', href: url }] : [],
    scripts: [
      {
        type: 'application/ld+json',
        children: toJsonLd({
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'CollectionPage',
              url,
              name: title,
              description,
              mainEntity: {
                '@type': 'ItemList',
                numberOfItems: stations.length,
                itemListElement: stations.map((station, index) => ({
                  '@type': 'ListItem',
                  position: index + 1,
                  name: station.name,
                  url: buildStationShareUrl(station),
                })),
              },
            },
            {
              '@type': 'BreadcrumbList',
              itemListElement: [
                { name: 'Antenna', item: SITE_URL },
                { name: 'Countries', item: `${SITE_URL}/countries` },
                { name: country.name, item: url },
              ].map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, ...crumb })),
            },
          ],
        }),
      },
    ],
  }
}

/**
 * Canonical URL for the home route. A view filtered only by country duplicates that
 * country's page, so it points there; every other variant points at the home URL.
 */
export function resolveHomeCanonical(
  search: StationsSearch,
  countries: readonly CountrySummary[],
): string {
  const { country, q, tag, favorites, recent } = search
  if (!country || q || tag || favorites || recent) return SITE_URL

  const match = countries.find((entry) => entry.name === country)
  if (!match?.code || match.stationCount < MIN_INDEXABLE_COUNTRY_STATIONS) return SITE_URL

  return buildCountryPageUrl(match.code)
}
