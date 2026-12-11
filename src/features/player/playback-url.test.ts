// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://antenna.test/"}
import { describe, expect, it } from 'vitest'
import { getPlaybackUrl } from '@/features/player/playback-url'

const PROXY = 'https://stream.antenna.test/'

describe('getPlaybackUrl on an HTTPS page', () => {
  it('routes HTTP streams through the proxy', () => {
    expect(getPlaybackUrl({ id: 'st-1', streamUrl: 'http://a.example:8000/live' }, PROXY)).toBe(
      'https://stream.antenna.test/api/radio/stream?stationId=st-1',
    )
  })

  it.each([
    ['HTTPS streams', 'https://a.example/live'],
    ['HLS playlists', 'http://a.example/live.m3u8?x=1'],
    ['PLS playlists', 'http://a.example/live.pls'],
  ])('leaves %s alone', (_label, streamUrl) => {
    expect(getPlaybackUrl({ id: 'st-1', streamUrl }, PROXY)).toBe(streamUrl)
  })

  it('leaves HTTP streams alone when no proxy is configured', () => {
    const streamUrl = 'http://a.example/live'
    expect(getPlaybackUrl({ id: 'st-1', streamUrl }, '')).toBe(streamUrl)
  })

  it('keeps a missing stream URL missing', () => {
    expect(getPlaybackUrl({ id: 'st-1', streamUrl: null }, PROXY)).toBeNull()
  })
})
