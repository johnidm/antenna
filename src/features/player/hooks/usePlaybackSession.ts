import { useSyncExternalStore } from 'react'
import {
  getPlaybackSessionServerSnapshot,
  getPlaybackSessionSnapshot,
  type PlaybackSessionSnapshot,
  subscribePlaybackSession,
} from '@/features/player/playback-session'

export function usePlaybackSessionSnapshot(): PlaybackSessionSnapshot {
  return useSyncExternalStore(
    subscribePlaybackSession,
    getPlaybackSessionSnapshot,
    getPlaybackSessionServerSnapshot,
  )
}
