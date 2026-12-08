type GenreDefinition = {
  readonly label: string
  readonly tag: string
}

/**
 * Curated popular radio genres ordered descending by active station count
 * in `src/server/data/stations.sqlite`. Each `tag` matches an exact tag value
 * stored in `radio_station.tags`.
 */
export const POPULAR_GENRES = [
  { label: 'Pop', tag: 'pop' },
  { label: 'News', tag: 'news' },
  { label: 'Rock', tag: 'rock' },
  { label: 'Talk', tag: 'talk' },
  { label: 'Classical', tag: 'classical' },
  { label: 'Dance', tag: 'dance' },
  { label: '80s', tag: '80s' },
  { label: 'Oldies', tag: 'oldies' },
  { label: 'Jazz', tag: 'jazz' },
  { label: 'Top 40', tag: 'top 40' },
  { label: '90s', tag: '90s' },
  { label: 'Electronic', tag: 'electronic' },
  { label: 'Classic Rock', tag: 'classic rock' },
  { label: 'Country', tag: 'country' },
  { label: '70s', tag: '70s' },
  { label: 'Alternative', tag: 'alternative' },
  { label: 'House', tag: 'house' },
  { label: 'Folk', tag: 'folk' },
  { label: 'Hip-Hop', tag: 'hiphop' },
  { label: 'Soul', tag: 'soul' },
  { label: 'Metal', tag: 'metal' },
  { label: 'Indie', tag: 'indie' },
  { label: 'R&B', tag: 'rnb' },
  { label: 'Techno', tag: 'techno' },
  { label: '60s', tag: '60s' },
  { label: 'Blues', tag: 'blues' },
  { label: 'Disco', tag: 'disco' },
  { label: 'Gospel', tag: 'gospel' },
  { label: 'Chillout', tag: 'chillout' },
  { label: 'Funk', tag: 'funk' },
  { label: 'Sports', tag: 'sports' },
  { label: 'Latino', tag: 'latino' },
  { label: 'Trance', tag: 'trance' },
  { label: '2000s', tag: '2000s' },
  { label: 'World Music', tag: 'world music' },
  { label: 'Ambient', tag: 'ambient' },
  { label: 'Salsa', tag: 'salsa' },
  { label: 'Rap', tag: 'rap' },
  { label: 'Reggae', tag: 'reggae' },
  { label: 'Lounge', tag: 'lounge' },
  { label: 'Reggaeton', tag: 'reggaeton' },
  { label: 'EDM', tag: 'edm' },
  { label: 'Punk', tag: 'punk' },
] as const satisfies readonly GenreDefinition[]

export type PopularGenreTag = (typeof POPULAR_GENRES)[number]['tag']
