import { describe, expect, it } from 'vitest'
import { gatherStationSources } from '@/server/station-sources.server'

const page = `<html><head><title>Radio Aurora</title>
<meta property="og:description" content="Jazz from Porto Alegre">
<link rel="icon" href="/logo.png">
<style>.x{}</style></head><body><p>Live &amp; loud</p><!-- <b>hidden note</b> -->
<audio src="/live.mp3"></audio>
<script>var s = "https:\\/\\/stream.example.com:8000\\/aurora"; secretCode()</script></body></html>`

describe('gatherStationSources', () => {
  it('digests a page into facts, absolute links and visible text', async () => {
    const { sourceText, unreadableUrls } = await gatherStationSources(
      'https://aurora.example.com/',
      async (url) => ({ url, headers: {}, contentType: 'text/html', isAudio: false, body: page }),
    )
    expect(unreadableUrls).toEqual([])
    for (const expected of [
      'Title: Radio Aurora',
      'og:description: Jazz from Porto Alegre',
      'Icon: https://aurora.example.com/logo.png',
      'https://aurora.example.com/live.mp3',
      'https://stream.example.com:8000/aurora',
      'Live & loud',
    ]) {
      expect(sourceText).toContain(expected)
    }
    expect(sourceText).not.toContain('secretCode')
    expect(sourceText).not.toContain('hidden note')
  })

  it('reads stream headers as UTF-8', async () => {
    const { sourceText } = await gatherStationSources('https://a.example/live', async (url) => ({
      url,
      headers: { 'icy-name': Buffer.from('Rádio Aurora').toString('latin1') },
      contentType: 'audio/mpeg',
      isAudio: true,
      body: '',
    }))
    expect(sourceText).toContain('icy-name: Rádio Aurora')
  })

  it('reports links that could not be read and fetches at most two', async () => {
    const asked: string[] = []
    const { unreadableUrls } = await gatherStationSources(
      'https://a.example https://b.example https://c.example',
      async (url) => {
        asked.push(url)
        return null
      },
    )
    expect(asked).toHaveLength(2)
    expect(unreadableUrls).toEqual(asked)
  })

  it('handles a page full of unclosed tags quickly', async () => {
    const body = '<script'.repeat(20_000) + '<'.repeat(50_000)
    const started = performance.now()
    await gatherStationSources('https://a.example', async (url) => ({
      url,
      headers: {},
      contentType: 'text/html',
      isAudio: false,
      body,
    }))
    expect(performance.now() - started).toBeLessThan(2000)
  })
})
