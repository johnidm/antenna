import { describe, expect, it, vi } from 'vitest'
import { resolveExtractionModel } from '@/server/ai-model.server'

describe('resolveExtractionModel', () => {
  it.each([
    ['openai:some-model', { OPENAI_API_KEY: 'test' }],
    ['anthropic:some-model', { ANTHROPIC_API_KEY: 'test' }],
    ['google:some-model', { GOOGLE_GENERATIVE_AI_API_KEY: 'test' }],
    ['compatible:llama3:8b', { AI_BASE_URL: 'http://localhost:11434/v1' }],
  ])('builds %s', (setting, env) => {
    const model = resolveExtractionModel({ AI_MODEL: setting, ...env })
    expect(model?.model).toMatchObject({ modelId: setting.slice(setting.indexOf(':') + 1) })
  })

  it('offers web search where the provider has it, unless turned off', () => {
    const env = { AI_MODEL: 'anthropic:some-model', ANTHROPIC_API_KEY: 'test' }
    expect(resolveExtractionModel(env)?.searchTools).toHaveProperty('web_search')
    expect(resolveExtractionModel({ ...env, AI_WEB_SEARCH: 'false' })?.searchTools).toBeNull()
    expect(
      resolveExtractionModel({
        AI_MODEL: 'compatible:some-model',
        AI_BASE_URL: 'http://localhost:11434/v1',
      })?.searchTools,
    ).toBeNull()
  })

  it('is null when unset, malformed or missing credentials', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    for (const AI_MODEL of [undefined, '', 'openai', 'openai:', 'toString:x', 'nope:x']) {
      expect(resolveExtractionModel({ AI_MODEL, OPENAI_API_KEY: 'test' })).toBeNull()
    }
    expect(resolveExtractionModel({ AI_MODEL: 'openai:some-model' })).toBeNull()
    expect(resolveExtractionModel({ AI_MODEL: 'compatible:some-model' })).toBeNull()
    warn.mockRestore()
  })
})
