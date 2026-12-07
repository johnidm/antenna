export const DEFAULT_GITHUB_REPO = 'johnidm/antenna'
export const GITHUB_REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/

const MAX_PREFILL_BODY_LENGTH = 3500

export type GitHubIssueSubmissionResult =
  | {
      ok: true
      mode: 'github'
      issueUrl: string
      issueNumber: number
    }
  | {
      ok: true
      mode: 'prefill'
      issueUrl: string
    }
  | {
      ok: false
      reason: 'not_found' | 'error'
      error: string
    }

export function stripControlChars(value: string, allowNewlines = false): string {
  let cleaned = ''
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i)
    const isAllowedWhitespace = allowNewlines && (code === 9 || code === 10 || code === 13)
    const isControlChar = (code >= 0 && code <= 31) || code === 127
    if (!isControlChar || isAllowedWhitespace) {
      cleaned += value[i]
    }
  }
  return cleaned
}

export function sanitizeSingleLineText(raw: string, maxLength: number): string {
  return stripControlChars(raw, true)
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

export function sanitizeMarkdownCell(raw: string | null | undefined, maxLength = 200): string {
  if (!raw) return '—'
  const cleaned = sanitizeSingleLineText(raw, maxLength)
    .replace(/\|/g, '\\|')
    .replace(/`/g, "'")
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[[\]]/g, '\\$&')
    .trim()
  return cleaned || '—'
}

export function sanitizeMarkdownCode(raw: string | null | undefined, maxLength = 500): string {
  if (!raw) return '—'
  const cleaned = sanitizeSingleLineText(raw, maxLength).replace(/`/g, '').trim()
  return cleaned ? `\`${cleaned}\`` : '—'
}

export function formatMarkdownBlockquote(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[[\]]/g, '\\$&')
    .split('\n')
    .map((line) => `> ${line}`)
    .join('\n')
}

export function buildPrefilledGitHubIssueUrl(params: {
  repo?: string
  title: string
  body: string
  labels: readonly string[]
}): string {
  const repo =
    params.repo && GITHUB_REPO_PATTERN.test(params.repo) ? params.repo : DEFAULT_GITHUB_REPO
  const body =
    params.body.length > MAX_PREFILL_BODY_LENGTH
      ? `${params.body.slice(0, MAX_PREFILL_BODY_LENGTH)}…`
      : params.body

  const url = new URL(`https://github.com/${repo}/issues/new`)
  url.searchParams.set('title', params.title)
  if (params.labels.length > 0) {
    url.searchParams.set('labels', params.labels.join(','))
  }
  url.searchParams.set('body', body)
  return url.toString()
}
