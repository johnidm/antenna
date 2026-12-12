import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { LanguageModel } from 'ai'

type Env = Record<string, string | undefined>
type ModelFactory = (modelId: string, env: Env) => LanguageModel | null

/** The only place that knows about providers: add one here to support it. */
const PROVIDERS: Record<string, ModelFactory> = {
  openai: (modelId, env) => {
    const apiKey = env.OPENAI_API_KEY?.trim()
    return apiKey ? createOpenAI({ apiKey })(modelId) : null
  },
  anthropic: (modelId, env) => {
    const apiKey = env.ANTHROPIC_API_KEY?.trim()
    return apiKey ? createAnthropic({ apiKey })(modelId) : null
  },
  google: (modelId, env) => {
    const apiKey = env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
    return apiKey ? createGoogleGenerativeAI({ apiKey })(modelId) : null
  },
  // Any OpenAI-compatible endpoint, such as Ollama, OpenRouter or Groq.
  compatible: (modelId, env) => {
    const baseURL = env.AI_BASE_URL?.trim()
    if (!baseURL) return null
    const apiKey = env.AI_API_KEY?.trim()
    return createOpenAICompatible({
      name: 'compatible',
      baseURL,
      ...(apiKey ? { apiKey } : {}),
    })(modelId)
  },
}

/** The model named by `AI_MODEL=<provider>:<model-id>`, or null when not usable. */
export function resolveExtractionModel(env: Env = process.env): LanguageModel | null {
  const setting = env.AI_MODEL?.trim()
  if (!setting) return null

  const separator = setting.indexOf(':')
  const provider = setting.slice(0, separator)
  const modelId = setting.slice(separator + 1)
  if (separator < 1 || !modelId || !Object.hasOwn(PROVIDERS, provider)) {
    console.warn('[resolveExtractionModel] AI_MODEL must be <provider>:<model-id>')
    return null
  }

  return PROVIDERS[provider](modelId, env)
}
