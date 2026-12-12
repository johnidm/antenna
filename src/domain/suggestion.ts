import {
  formatMarkdownBlockquote,
  sanitizeSingleLineText,
  stripControlChars,
} from '@/domain/github-issues'

export const SUGGESTION_LABEL = 'suggestion'
export const MAX_SUGGESTION_LENGTH = 2000

const MAX_TITLE_PREVIEW_LENGTH = 72

export type ValidatedSuggestionInput = {
  message: string
}

/** What a caller sends; the validator still checks it at runtime. */
export type SuggestionInput = ValidatedSuggestionInput

export function validateSuggestionInput(raw: unknown): ValidatedSuggestionInput {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Invalid suggestion input')
  }

  const input = raw as Record<string, unknown>
  if (typeof input.message !== 'string') {
    throw new Error('Invalid suggestion message')
  }

  const cleaned = stripControlChars(input.message, true).trim()
  if (!cleaned) {
    throw new Error('Suggestion message is required')
  }

  return {
    message: cleaned.slice(0, MAX_SUGGESTION_LENGTH),
  }
}

export function formatSuggestionIssueTitle(message: string): string {
  const firstLine =
    message
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ''

  const clean = sanitizeSingleLineText(firstLine, MAX_TITLE_PREVIEW_LENGTH + 1)
  if (!clean) return '[Suggestion] Community feedback'

  const preview =
    clean.length > MAX_TITLE_PREVIEW_LENGTH
      ? `${clean.slice(0, MAX_TITLE_PREVIEW_LENGTH).trimEnd()}…`
      : clean
  return `[Suggestion] ${preview}`
}

export function formatSuggestionIssueBody(
  input: ValidatedSuggestionInput,
  submittedAt: string,
): string {
  return [
    '### Community Suggestion',
    '',
    formatMarkdownBlockquote(input.message),
    '',
    `**Submitted At:** ${submittedAt}`,
  ].join('\n')
}
