import { LINKS } from '@/config/links'

const SITE_TITLE = 'Antenna: Where Radio Streaming Comes Alive'
const SITE_DESCRIPTION =
  'Tune in to curated live radio stations from around the world with Antenna.'
export const SITE_TAGLINE = 'Live radio from everywhere'

export const SITE_URL = 'https://antenna.show'
const OG_IMAGE_PATH = '/logo/antenna-512.png'
export const OG_IMAGE_URL = `${SITE_URL}${OG_IMAGE_PATH}`

// Site-wide structured data: identifies Antenna as an entity (WebSite + WebApplication)
// and its author, and exposes the on-site search action for AI engines and rich results.
export const SITE_JSON_LD = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: SITE_URL,
      name: 'Antenna',
      description: SITE_DESCRIPTION,
      publisher: { '@id': `${SITE_URL}/#person` },
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${SITE_URL}/?q={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'WebApplication',
      '@id': `${SITE_URL}/#app`,
      url: SITE_URL,
      name: 'Antenna',
      description:
        'Discover and stream 30,000+ live radio stations from around the world. Free and open source, no account required.',
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'Web',
      browserRequirements: 'Requires JavaScript.',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      author: { '@id': `${SITE_URL}/#person` },
    },
    {
      '@type': 'Person',
      '@id': `${SITE_URL}/#person`,
      name: 'Johni Douglas Marangon',
      url: `${SITE_URL}/about`,
      sameAs: [LINKS.website, LINKS.github, LINKS.linkedin, LINKS.youtube, LINKS.blog],
    },
  ],
})

export const DEFAULT_META = [
  { charSet: 'utf-8' },
  { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
  { title: SITE_TITLE },
  { name: 'description', content: SITE_DESCRIPTION },
  { name: 'application-name', content: 'Antenna' },
  { name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)' },
  { name: 'theme-color', content: '#0a0a0a', media: '(prefers-color-scheme: dark)' },
  { name: 'mobile-web-app-capable', content: 'yes' },
  { name: 'apple-mobile-web-app-capable', content: 'yes' },
  { name: 'apple-mobile-web-app-title', content: 'Antenna' },
  { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
  { property: 'og:title', content: SITE_TITLE },
  { property: 'og:description', content: SITE_DESCRIPTION },
  { property: 'og:type', content: 'website' },
  { property: 'og:url', content: SITE_URL },
  { property: 'og:image', content: OG_IMAGE_URL },
  { property: 'og:image:alt', content: 'Antenna logo' },
  { name: 'twitter:card', content: 'summary' },
  { name: 'twitter:title', content: SITE_TITLE },
  { name: 'twitter:description', content: SITE_DESCRIPTION },
  { name: 'twitter:image', content: OG_IMAGE_URL },
]
