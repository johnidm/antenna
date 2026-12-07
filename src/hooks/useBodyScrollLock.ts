import { useEffect } from 'react'

/**
 * Locks background `document.body` scroll while `enabled` is true, restoring the
 * previous overflow value on cleanup. Safe to call during SSR (no-ops without a DOM).
 */
export function useBodyScrollLock(enabled: boolean): void {
  useEffect(() => {
    if (!enabled || typeof document === 'undefined') return

    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [enabled])
}
