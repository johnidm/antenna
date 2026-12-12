import { Loader2, Pause, Play, RotateCw } from 'lucide-react'
import type { PlaybackState } from '@/features/player/station-playback'

/** Icon for a station's round play button, which must carry the `group/play` class. */
export function StationActionIcon({ state }: { state: PlaybackState }) {
  if (state === 'connecting') {
    return <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
  }
  if (state === 'playing') {
    return (
      <>
        <span
          className="player-eq group-hover/play:hidden group-focus-visible/play:hidden"
          aria-hidden="true"
        >
          <span />
          <span />
          <span />
        </span>
        <Pause
          className="hidden h-3.5 w-3.5 fill-current group-hover/play:block group-focus-visible/play:block"
          aria-hidden="true"
        />
      </>
    )
  }
  if (state === 'offline') return <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
  return <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" aria-hidden="true" />
}
