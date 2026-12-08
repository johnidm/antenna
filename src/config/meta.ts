const SITE_TITLE = 'Antenna: Where Radio Streaming Comes Alive'
const SITE_DESCRIPTION =
  'Tune in to curated live radio stations from around the world with Antenna.'
export const SITE_TAGLINE = 'Live radio from everywhere'

export const SITE_URL = 'https://antenna.show'
const OG_IMAGE_PATH = '/logo/antenna-512.png'
export const OG_IMAGE_URL = `${SITE_URL}${OG_IMAGE_PATH}`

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
