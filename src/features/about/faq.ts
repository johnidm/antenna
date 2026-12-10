export interface AboutFaqItem {
  question: string
  answer: string
}

/**
 * Single source of truth for the About page FAQ. Consumed both by the visible
 * `AboutFaq` component and by the `FAQPage` structured data in the route head,
 * so the rendered copy and the schema can never drift apart.
 */
export function buildAboutFaq(stationCount: number): AboutFaqItem[] {
  const stations = stationCount > 0 ? `${stationCount.toLocaleString('en-US')}+` : 'thousands of'

  return [
    {
      question: 'What is Antenna?',
      answer:
        'Antenna is a free, open-source web app for discovering and streaming live radio stations from around the world. You can browse by search, country, language, or genre, or explore stations on an interactive globe.',
    },
    {
      question: 'Is Antenna free?',
      answer:
        'Yes. Antenna is completely free and open source, with no account, sign-up, or payment required.',
    },
    {
      question: 'How many radio stations are available?',
      answer: `Antenna streams ${stations} live radio stations from countries and territories around the world, searchable by name, country, language, and genre.`,
    },
    {
      question: 'Does Antenna have an API?',
      answer:
        'Yes. Antenna exposes a public REST API at /api/radio/stations so you can query the station catalog programmatically. See the REST API section on this page for parameters and examples.',
    },
  ]
}
