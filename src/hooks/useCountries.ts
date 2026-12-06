import { useMatch } from '@tanstack/react-router'
import type { CountrySummary } from '@/domain/station'

const EMPTY_COUNTRIES: CountrySummary[] = []

/**
 * Reads the country list the root loader attaches to every route, so pages
 * that need it don't each duplicate the `useMatch('__root__')` selector.
 */
export function useCountries(): CountrySummary[] {
  return (
    useMatch({
      from: '__root__',
      shouldThrow: false,
      select: (match) => match.loaderData?.countries,
    }) ?? EMPTY_COUNTRIES
  )
}
