import { useMatch } from '@tanstack/react-router'
import { useEffect, useSyncExternalStore } from 'react'
import { fetchUserCountry } from '@/functions/stations.functions'

type UserCountryState = {
  resolved: boolean
  country: string | null
}

const INITIAL_STATE: UserCountryState = Object.freeze({
  resolved: false,
  country: null,
})

let currentState: UserCountryState = INITIAL_STATE
let inflightRequest: Promise<string | null> | null = null
let storeGeneration = 0
const listeners = new Set<() => void>()

function emitChange() {
  for (const listener of listeners) {
    listener()
  }
}

function setResolvedCountry(country: string | null) {
  if (currentState.resolved && currentState.country === country) return
  currentState = { resolved: true, country }
  emitChange()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): UserCountryState {
  return currentState
}

function getServerSnapshot(): UserCountryState {
  return INITIAL_STATE
}

export function resetUserCountryStore(): void {
  storeGeneration += 1
  currentState = INITIAL_STATE
  inflightRequest = null
  emitChange()
}

/**
 * Resolves the visitor's country without leaking per-user geo headers into
 * publicly cached SSR routes (`/about`, `/countries`, `/stations/$stationId`).
 *
 * - On `/` (dynamic SSR), reads `yourCountry` immediately from the home loader.
 * - On publicly cached routes, fetches `fetchUserCountry()` once per browser
 *   session after hydration and caches it across navigations.
 */
export function useUserCountry(): string | null {
  const homeYourCountry = useMatch({
    from: '/',
    shouldThrow: false,
    select: (match) => match.loaderData?.yourCountry,
  })
  const storeState = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  useEffect(() => {
    if (homeYourCountry !== undefined) {
      setResolvedCountry(homeYourCountry)
      return
    }

    if (currentState.resolved || inflightRequest) return

    const generation = storeGeneration
    const request = fetchUserCountry()
      .catch(() => null)
      .then((country) => {
        if (generation === storeGeneration) {
          setResolvedCountry(country)
        }
        return country
      })
      .finally(() => {
        if (inflightRequest === request) {
          inflightRequest = null
        }
      })

    inflightRequest = request
  }, [homeYourCountry])

  if (homeYourCountry !== undefined) {
    return homeYourCountry
  }

  return storeState.country
}
