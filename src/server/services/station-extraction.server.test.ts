import { MockLanguageModelV4 } from 'ai/test'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { listCountriesMock } = vi.hoisted(() => ({ listCountriesMock: vi.fn() }))

vi.mock('@/server/repositories/stations.server', () => ({ listCountries: listCountriesMock }))

import { extractStationForUi } from '@/server/services/station-extraction.server'

function modelAnswering(text: string) {
  return new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: 'text', text }],
      finishReason: { unified: 'stop', raw: 'stop' },
      usage: {
        inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 1, text: 1, reasoning: 0 },
      },
      warnings: [],
    },
  })
}

const answer = JSON.stringify({
  name: 'Radio Aurora',
  streamUrl: 'https://aurora.example.com/live',
  country: 'Brasil',
  countryCode: 'BR',
  genres: ['jazz'],
  homepageUrl: null,
  logoUrl: 'https://invented.example.com/logo.png',
})

const content = 'Radio Aurora https://aurora.example.com/live'

describe('extractStationForUi', () => {
  beforeEach(() => {
    listCountriesMock.mockResolvedValue([{ name: 'Brazil', code: 'BR', stationCount: 1 }])
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('returns normalized fields and reports unreadable links', async () => {
    const model = modelAnswering(answer)
    const result = await extractStationForUi({ content }, { model, fetchUrl: async () => null })

    expect(result).toEqual({
      ok: true,
      station: {
        name: 'Radio Aurora',
        streamUrl: 'https://aurora.example.com/live',
        country: 'Brazil',
        genres: ['Jazz'],
      },
      unreadableUrls: ['https://aurora.example.com/live'],
    })
    expect(JSON.stringify(model.doGenerateCalls[0].prompt)).toContain(content)
  })

  it('returns a safe error for output that is not the expected object', async () => {
    const result = await extractStationForUi(
      { content: 'Radio Aurora' },
      { model: modelAnswering('sorry') },
    )
    expect(result).toMatchObject({ ok: false })
  })

  it('returns a safe error when the model is too slow', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: ({ abortSignal }) =>
        new Promise((_resolve, reject) => {
          abortSignal?.addEventListener('abort', () => reject(abortSignal.reason))
        }),
    })
    const result = await extractStationForUi({ content: 'Aurora' }, { model, timeoutMs: 10 })
    expect(result).toMatchObject({ ok: false })
  })

  it('returns a safe error when no model is configured', async () => {
    expect(await extractStationForUi({ content: 'Aurora' }, { env: {} })).toMatchObject({
      ok: false,
    })
  })
})
