import { useEffect, useState } from 'react'
import type { DailyDiscovery } from '@/domain/daily-discovery'
import { fetchDailyDiscovery } from '@/functions/stations.functions'

// Avoids a tight refetch loop when the client clock runs ahead of the server's.
const MIN_REFRESH_DELAY_MS = 60_000

/**
 * Keeps the daily station current in tabs left open past the daily rollover, without
 * rerunning the route loader (which would reshuffle the recommendations).
 */
export function useDailyDiscovery(initial: DailyDiscovery | null): DailyDiscovery | null {
  const [state, setState] = useState({ source: initial, daily: initial })
  const daily = state.source === initial ? state.daily : initial

  useEffect(() => {
    if (!daily) return

    let cancelled = false
    const delay = Math.max(Date.parse(daily.expiresAt) - Date.now(), MIN_REFRESH_DELAY_MS)
    const timer = setTimeout(async () => {
      const next = await fetchDailyDiscovery().catch(() => null)
      if (cancelled) return
      // On failure keep the current station; the new object identity schedules another try.
      setState({ source: initial, daily: next ?? { ...daily } })
    }, delay)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [initial, daily])

  return daily
}
