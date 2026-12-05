import { useSyncExternalStore } from 'react'
import {
  getHistoryServerSnapshot,
  getHistorySnapshot,
  subscribeHistory,
} from '@/features/history/historyStore'

export function useHistory() {
  const snapshot = useSyncExternalStore(
    subscribeHistory,
    getHistorySnapshot,
    getHistoryServerSnapshot,
  )

  return {
    history: snapshot.items,
  }
}
