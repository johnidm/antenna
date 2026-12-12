import { describe, expect, it, vi } from 'vitest'
import { fetchIcyMetadata, isSafePublicStreamUrl } from '@/server/icy.server'

function buildIcyPayload(metaInt: number, blocks: Uint8Array[]): Uint8Array {
  const parts: Uint8Array[] = []
  let total = 0

  for (const meta of blocks) {
    const audio = new Uint8Array(metaInt).fill(0xaa)
    const lengthByte = Math.ceil(meta.byteLength / 16)
    const padded = new Uint8Array(lengthByte * 16)
    padded.set(meta)

    parts.push(audio, new Uint8Array([lengthByte]), padded)
    total += audio.byteLength + 1 + padded.byteLength
  }

  const combined = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    combined.set(part, offset)
    offset += part.byteLength
  }
  return combined
}

function createChunkedStream(payload: Uint8Array, chunkSize: number): ReadableStream<Uint8Array> {
  let offset = 0
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (offset >= payload.byteLength) {
        controller.close()
        return
      }
      const next = payload.subarray(offset, Math.min(offset + chunkSize, payload.byteLength))
      offset += next.byteLength
      controller.enqueue(next)
    },
  })
}

describe('isSafePublicStreamUrl', () => {
  it('accepts public http and https URLs', () => {
    expect(isSafePublicStreamUrl('https://stream.example.com/live.mp3')?.href).toBe(
      'https://stream.example.com/live.mp3',
    )
    expect(isSafePublicStreamUrl('http://198.51.100.10:8000/stream')?.href).toBe(
      'http://198.51.100.10:8000/stream',
    )
  })

  it('rejects non-http protocols, localhost, and private IP ranges', () => {
    expect(isSafePublicStreamUrl('file:///etc/passwd')).toBeNull()
    expect(isSafePublicStreamUrl('http://localhost:8000/stream')).toBeNull()
    expect(isSafePublicStreamUrl('http://127.0.0.1:8000/stream')).toBeNull()
    expect(isSafePublicStreamUrl('http://169.254.169.254/latest/meta-data')).toBeNull()
    expect(isSafePublicStreamUrl('http://10.0.0.1/stream')).toBeNull()
    expect(isSafePublicStreamUrl('http://192.168.1.50/stream')).toBeNull()
    expect(isSafePublicStreamUrl('http://172.16.0.1/stream')).toBeNull()
    expect(isSafePublicStreamUrl('http://[::1]:8000/stream')).toBeNull()
    expect(isSafePublicStreamUrl('http://[::ffff:127.0.0.1]:8000/stream')).toBeNull()
    expect(isSafePublicStreamUrl('http://radio.local/stream')).toBeNull()
  })
})

describe('fetchIcyMetadata', () => {
  it('reads StreamTitle across arbitrarily split chunks', async () => {
    const meta = new TextEncoder().encode("StreamTitle='Miles Davis - So What';StreamUrl='';")
    const payload = buildIcyPayload(32, [meta])

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(createChunkedStream(payload, 7), {
        status: 200,
        headers: {
          'content-type': 'audio/mpeg',
          'icy-metaint': '32',
        },
      }),
    )

    const result = await fetchIcyMetadata('https://stream.example.com/jazz', {
      fetchImpl: fetchMock,
    })

    expect(result).toEqual({
      supported: true,
      rawTitle: 'Miles Davis - So What',
      streamInfo: {
        codec: 'MP3',
        bitrateKbps: null,
        sampleRateHz: null,
        channels: null,
        genre: null,
        description: null,
        icyName: null,
      },
      transient: false,
    })
    expect(fetchMock).toHaveBeenCalledWith(
      'https://stream.example.com/jazz',
      expect.objectContaining({
        method: 'GET',
        redirect: 'manual',
        headers: expect.objectContaining({
          'Icy-MetaData': '1',
        }),
      }),
    )
  })

  it('falls back to iso-8859-1 when UTF-8 decoding fails', async () => {
    // "StreamTitle='Édith Piaf - La Vie En Rose';" encoded as ISO-8859-1 (É = 0xC9)
    const prefix = new TextEncoder().encode("StreamTitle='")
    const suffix = new TextEncoder().encode("dith Piaf - La Vie En Rose';")
    const meta = new Uint8Array(prefix.length + 1 + suffix.length)
    meta.set(prefix, 0)
    meta[prefix.length] = 0xc9
    meta.set(suffix, prefix.length + 1)

    const payload = buildIcyPayload(16, [meta])
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(createChunkedStream(payload, 10), {
        status: 200,
        headers: { 'icy-metaint': '16' },
      }),
    )

    const result = await fetchIcyMetadata('https://stream.example.com/fr', {
      fetchImpl: fetchMock,
    })

    expect(result).toEqual({
      supported: true,
      rawTitle: 'Édith Piaf - La Vie En Rose',
      streamInfo: null,
      transient: false,
    })
  })

  it('reads the second block when the first metadata block is empty', async () => {
    const emptyBlock = new Uint8Array(0)
    const secondBlock = new TextEncoder().encode("StreamTitle='Jobim - Wave';")
    const payload = buildIcyPayload(24, [emptyBlock, secondBlock])

    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(createChunkedStream(payload, 13), {
        status: 200,
        headers: { 'icy-metaint': '24' },
      }),
    )

    const result = await fetchIcyMetadata('https://stream.example.com/bossa', {
      fetchImpl: fetchMock,
    })

    expect(result).toEqual({
      supported: true,
      rawTitle: 'Jobim - Wave',
      streamInfo: null,
      transient: false,
    })
  })

  it('returns supported: false while preserving streamInfo when icy-metaint header is absent', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(createChunkedStream(new Uint8Array(64), 16), {
        status: 200,
        headers: {
          'content-type': 'audio/mpeg',
          'icy-br': '128',
          'ice-audio-info': 'ice-samplerate=44100;ice-channels=2',
        },
      }),
    )

    const result = await fetchIcyMetadata('https://stream.example.com/plain', {
      fetchImpl: fetchMock,
    })

    expect(result).toEqual({
      supported: false,
      rawTitle: null,
      streamInfo: {
        codec: 'MP3',
        bitrateKbps: 128,
        sampleRateHz: 44100,
        channels: 2,
        genre: null,
        description: null,
        icyName: null,
      },
      transient: false,
    })
  })

  it('follows safe redirects and blocks redirects to private hosts', async () => {
    const meta = new TextEncoder().encode("StreamTitle='Redirected - Track';")
    const payload = buildIcyPayload(16, [meta])

    const safeFetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: 'https://cdn.example.com/live' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(createChunkedStream(payload, 32), {
          status: 200,
          headers: { 'icy-metaint': '16' },
        }),
      )

    const okResult = await fetchIcyMetadata('https://stream.example.com/start', {
      fetchImpl: safeFetchMock,
    })
    expect(okResult).toEqual({
      supported: true,
      rawTitle: 'Redirected - Track',
      streamInfo: null,
      transient: false,
    })

    const unsafeFetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: 'http://127.0.0.1:8080/internal' },
      }),
    )

    const blockedResult = await fetchIcyMetadata('https://stream.example.com/evil', {
      fetchImpl: unsafeFetchMock,
    })
    expect(blockedResult).toEqual({
      supported: false,
      rawTitle: null,
      streamInfo: null,
      transient: false,
    })
    expect(unsafeFetchMock).toHaveBeenCalledTimes(1)
  })

  it('resolves .pls playlist files and probes the embedded stream URL', async () => {
    const meta = new TextEncoder().encode("StreamTitle='Playlist Artist - Song';")
    const payload = buildIcyPayload(16, [meta])

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response('[playlist]\nNumberOfEntries=1\nFile1=https://audio.example.com/mount\n', {
          status: 200,
          headers: { 'content-type': 'audio/x-scpls' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(createChunkedStream(payload, 32), {
          status: 200,
          headers: { 'icy-metaint': '16' },
        }),
      )

    const result = await fetchIcyMetadata('https://stream.example.com/listen.pls', {
      fetchImpl: fetchMock,
    })

    expect(result).toEqual({
      supported: true,
      rawTitle: 'Playlist Artist - Song',
      streamInfo: null,
      transient: false,
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('marks network failures as transient instead of permanently unsupported', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(new Error('ECONNRESET'))

    const result = await fetchIcyMetadata('https://stream.example.com/down', {
      fetchImpl: fetchMock,
    })

    expect(result).toEqual({
      supported: false,
      rawTitle: null,
      streamInfo: null,
      transient: true,
    })
  })
})
