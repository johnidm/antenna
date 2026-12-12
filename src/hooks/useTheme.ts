import { useSyncExternalStore } from 'react'
import { getThemeServerSnapshot, getThemeSnapshot, setThemeMode, subscribeTheme } from '@/lib/theme'

export function useTheme() {
  const snapshot = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getThemeServerSnapshot)

  return {
    mode: snapshot.mode,
    resolved: snapshot.resolved,
    setMode: setThemeMode,
  }
}
