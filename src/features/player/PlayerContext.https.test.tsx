// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://antenna.test/"}
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Station, validateStationKeyInput } from '@/domain/station'

const { fetchStationProfileMock } = vi.hoisted(() => ({ fetchStationProfileMock: vi.fn() }))

vi.mock('@/functions/stations.functions', () => ({
  fetchStations: vi.fn(),
  fetchRandomStation: vi.fn(),
  fetchStationProfile: fetchStationProfileMock,
}))

import { PlayerProvider, usePlayer } from '@/features/player/PlayerContext'
import { resetStreamStatusStore } from '@/features/player/stream-status-store'

const httpStation: Station = {
  id: 'st-1',
  name: 'Alpha',
  slug: 'alpha',
  country: 'Russia',
  countryCode: 'RU',
  language: 'russian',
  streamUrl: 'http://stream.example.com:8000/live',
  homepageUrl: null,
  logoUrl: null,
  tags: [],
}
const httpsStation: Station = { ...httpStation, streamUrl: 'https://stream.example.com:8000/live' }

let latest: ReturnType<typeof usePlayer>

function Harness() {
  latest = usePlayer()
  return null
}

describe('PlayerContext on an HTTPS page', () => {
  let container: HTMLDivElement
  let root: Root
  let playSpy: ReturnType<typeof vi.spyOn>

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    fetchStationProfileMock.mockReset()
    resetStreamStatusStore()
    container = document.createElement('div')
    root = createRoot(container)
    act(() => {
      root.render(
        <PlayerProvider>
          <Harness />
        </PlayerProvider>,
      )
    })
  })

  /** Runs the real input validator, so a wrong argument shape fails here as it would in the app. */
  const serveProfile = (station: Station) => {
    fetchStationProfileMock.mockImplementation(async ({ data }: { data: unknown }) => {
      validateStationKeyInput(data)
      return { ok: true, station }
    })
  }

  afterEach(() => {
    act(() => root.unmount())
    window.localStorage.clear()
    resetStreamStatusStore()
    vi.restoreAllMocks()
  })

  it('reports an HTTP-only stream as blocked immediately, without trying to play it', async () => {
    serveProfile(httpStation)

    await act(async () => latest.playStation(httpStation))

    expect(latest.status).toBe('offline')
    expect(latest.failureReason).toBe('mixed_content')
    expect(latest.error).toBe('Blocked (HTTP stream)')
    expect(playSpy).not.toHaveBeenCalled()
  })

  it('plays the catalog HTTPS URL when a saved station still has the old HTTP one', async () => {
    serveProfile(httpsStation)

    await act(async () => latest.playStation(httpStation))

    expect(latest.currentStation?.streamUrl).toBe(httpsStation.streamUrl)
    expect(latest.status).toBe('buffering')
    expect(playSpy).toHaveBeenCalledTimes(1)
  })

  it('plays HTTPS streams without refetching the station', async () => {
    await act(async () => latest.playStation(httpsStation))

    expect(latest.status).toBe('buffering')
    expect(fetchStationProfileMock).not.toHaveBeenCalled()
  })
})
