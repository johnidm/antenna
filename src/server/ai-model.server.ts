import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createOpenAI } from '@ai-sdk/openai'
import { createOpenAICompatible } from '@ai-sdk/openai-compatible'
import type { LanguageModel, ToolSet } from 'ai'

type Env = Record<string, string | undefined>
type ResolvedModel = {
  model: LanguageModel
  /** The provider's own web search tool; null when it has none or search is off. */
  searchTools: ToolSet | null
}
type ModelFactory = (modelId: string, env: Env) => ResolvedModel | null

const MAX_SEARCHES = 3

/** The only place that knows about providers: add one here to support it. */
const PROVIDERS: Record<string, ModelFactory> = {
  openai: (modelId, env) => {
    const apiKey = env.OPENAI_API_KEY?.trim()
    if (!apiKey) return null
    const provider = createOpenAI({ apiKey })
    return {
      model: provider(modelId),
      searchTools: { web_search: provider.tools.webSearch({ searchContextSize: 'low' }) },
    }
  },
  anthropic: (modelId, env) => {
    const apiKey = env.ANTHROPIC_API_KEY?.trim()
    if (!apiKey) return null
    const provider = createAnthropic({ apiKey })
    return {
      model: provider(modelId),
      searchTools: { web_search: provider.tools.webSearch_20250305({ maxUses: MAX_SEARCHES }) },
    }
  },
  google: (modelId, env) => {
    const apiKey = env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()
    if (!apiKey) return null
    const provider = createGoogleGenerativeAI({ apiKey })
    return {
      model: provider(modelId),
      searchTools: { google_search: provider.tools.googleSearch({}) },
    }
  },
  // Any OpenAI-compatible endpoint, such as Ollama, OpenRouter or Groq.
  compatible: (modelId, env) => {
    const baseURL = env.AI_BASE_URL?.trim()
    if (!baseURL) return null
    const apiKey = env.AI_API_KEY?.trim()
    const provider = createOpenAICompatible({
      name: 'compatible',
      baseURL,
      ...(apiKey ? { apiKey } : {}),
    })
    return { model: provider(modelId), searchTools: null }
  },
}

/** The model named by `AI_MODEL=<provider>:<model-id>`, or null when not usable. */
export function resolveExtractionModel(env: Env = process.env): ResolvedModel | null {
  const setting = env.AI_MODEL?.trim()
  if (!setting) return null

  const separator = setting.indexOf(':')
  const provider = setting.slice(0, separator)
  const modelId = setting.slice(separator + 1)
  if (separator < 1 || !modelId || !Object.hasOwn(PROVIDERS, provider)) {
    console.warn('[resolveExtractionModel] AI_MODEL must be <provider>:<model-id>')
    return null
  }

  const resolved = PROVIDERS[provider](modelId, env)
  if (resolved && env.AI_WEB_SEARCH?.trim().toLowerCase() === 'false') {
    return { ...resolved, searchTools: null }
  }
  return resolved
}
