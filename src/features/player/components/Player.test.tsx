// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'

vi.mock('@/server/functions/stations.fn', () => ({
  fetchStations: vi.fn(),
}))

import { InlinePlayer } from '@/features/player/components/InlinePlayer'
import { Player } from '@/features/player/components/Player'
import { PlayerProvider, usePlayer } from '@/features/player/context/PlayerContext'

const sampleStation: Station = {
  id: 'st-1',
  name: 'Nova FM',
  country: 'Brazil',
  countryCode: 'BR',
  language: 'portuguese',
  streamUrl: 'https://stream.example.com/nova',
  homepageUrl: 'https://nova.example.com',
  logoUrl: 'https://nova.example.com/broken-logo.png',
  tags: ['jazz'],
}

function PlayerController({
  onReady,
}: {
  onReady: (setter: (station: Station | null) => void) => void
}) {
  const { setCurrentStation } = usePlayer()
  onReady(setCurrentStation)
  return null
}

describe('Player & InlinePlayer UI behavior', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.restoreAllMocks()
  })

  it('applies initial 0.8 volume on late <audio> mount and falls back when station logo fails', () => {
    let setStation: ((station: Station | null) => void) | undefined

    act(() => {
      root.render(
        <PlayerProvider>
          <PlayerController
            onReady={(setter) => {
              setStation = setter
            }}
          />
          <Player />
        </PlayerProvider>,
      )
    })

    // Initially no station -> no <audio> mounted
    expect(container.querySelector('audio')).toBeNull()

    // Select a station -> <audio> mounts and must immediately receive volume=0.8
    act(() => {
      setStation?.(sampleStation)
    })

    const audio = container.querySelector('audio') as HTMLAudioElement | null
    expect(audio).not.toBeNull()
    expect(audio?.volume).toBeCloseTo(0.8, 2)

    // Broken logo fires error -> StationAvatar switches to monogram fallback "N"
    const img = container.querySelector('img')
    expect(img).not.toBeNull()
    act(() => {
      img?.dispatchEvent(new Event('error'))
    })
    expect(container.querySelector('img')).toBeNull()
    expect(container.textContent).toContain('N')
  })

  it('allows retrying InlinePlayer after a transient stream error', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)

    act(() => {
      root.render(<InlinePlayer src="https://stream.example.com/preview" />)
    })

    const audio = container.querySelector('audio') as HTMLAudioElement
    const button = container.querySelector('button') as HTMLButtonElement
    expect(button.disabled).toBe(false)

    // Simulate stream failure
    act(() => {
      audio.dispatchEvent(new Event('error'))
    })

    expect(button.disabled).toBe(false)
    expect(button.getAttribute('aria-label')).toBe('Retry preview')

    // Clicking retries playback
    act(() => {
      button.click()
    })

    expect(playSpy).toHaveBeenCalledTimes(1)
  })
})
