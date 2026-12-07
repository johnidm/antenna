import { useEffect } from 'react'

/**
 * Invokes `onEscape` whenever the Escape key is pressed while `enabled` is true.
 * Safe to call during SSR (no-ops without a `window`).
 */
export function useOnEscape(onEscape: () => void, enabled = true): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onEscape()
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [onEscape, enabled])
}
