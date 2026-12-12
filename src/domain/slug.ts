const MAX_STATION_SLUG_LENGTH = 100
const MAX_BASE_SLUG_LENGTH = 80
const FALLBACK_SLUG = 'station'

const COMBINING_MARKS = /\p{M}+/gu
const NON_WORD_RUNS = /[^\p{L}\p{N}]+/gu
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SLUG_PATTERN = /^[\p{Ll}\p{Lo}\p{Lm}\p{N}]+(?:-[\p{Ll}\p{Lo}\p{Lm}\p{N}]+)*$/u

function truncateOnDash(slug: string, maxLength: number): string {
  if (slug.length <= maxLength) return slug
  const cut = slug.slice(0, maxLength)
  const lastDash = cut.lastIndexOf('-')
  return (lastDash > 0 ? cut.slice(0, lastDash) : cut).replace(/-+$/, '')
}

/**
 * Turns a station name into a URL slug: diacritics stripped, lowercased, every run of
 * non-letter/non-digit characters collapsed into one dash. Non-Latin letters are kept
 * so Cyrillic, CJK, etc. names stay readable. Never returns an empty string or a
 * UUID-shaped value (so slugs and station ids cannot collide).
 */
export function slugifyStationName(name: string): string {
  const base = name
    .normalize('NFKD')
    .replace(COMBINING_MARKS, '')
    .toLowerCase()
    .replace(NON_WORD_RUNS, '-')
    .replace(/^-+|-+$/g, '')

  const slug = truncateOnDash(base, MAX_BASE_SLUG_LENGTH)
  if (!slug) return FALLBACK_SLUG
  return UUID_PATTERN.test(slug) ? `${slug}-${FALLBACK_SLUG}` : slug
}

/**
 * Slugifies `name` and claims the first free variant in `used` (`base`, `base-2`,
 * `base-3`, …), adding it to the set.
 */
export function claimUniqueSlug(name: string, used: Set<string>): string {
  const base = slugifyStationName(name)
  let candidate = base
  for (let suffix = 2; used.has(candidate); suffix += 1) {
    candidate = `${base}-${suffix}`
  }
  used.add(candidate)
  return candidate
}

export function isValidStationSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_STATION_SLUG_LENGTH &&
    SLUG_PATTERN.test(value)
  )
}
