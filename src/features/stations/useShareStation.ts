import { useEffect, useRef, useState } from 'react'
import type { Station } from '@/domain/station'
import { buildStationShareUrl } from '@/domain/station'

type ShareableStation = Pick<Station, 'id' | 'name'>

export function useShareStation() {
  const [copied, setCopied] = useState(false)
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  const share = async (station: ShareableStation) => {
    const url = buildStationShareUrl(station.id)

    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title: station.name, url })
        return
      } catch {
        // User cancelled or share unavailable — fall back to copy
      }
    }

    try {
      await navigator.clipboard?.writeText(url)
      setCopied(true)
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current)
      }
      copyTimerRef.current = setTimeout(() => {
        setCopied(false)
        copyTimerRef.current = null
      }, 2000)
    } catch {
      // Clipboard API unavailable or denied — fail silently
    }
  }

  return { copied, share }
}
