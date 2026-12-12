import {
  buildPrefilledGitHubIssueUrl,
  DEFAULT_GITHUB_REPO,
  GITHUB_REPO_PATTERN,
  type GitHubIssueSubmissionResult,
} from '@/domain/github-issues'
import {
  formatStationReportCommentBody,
  formatStationReportIssueBody,
  formatStationReportIssueTitle,
  STATION_REPORT_ID_TOKEN_PREFIX,
  STATION_REPORT_LABEL,
  type StationReportReason,
  stationReportGithubLabel,
} from '@/domain/report'
import { type Station, toSafeHttpUrl } from '@/domain/station'

const GITHUB_API_BASE = 'https://api.github.com'
const GITHUB_API_TIMEOUT_MS = 8000
const USER_AGENT = 'AntennaCommunityBot/1.0'

type GitHubIssuesConfig = {
  token: string
  repo: string
}

type GitHubIssueSummary = {
  number: number
  html_url: string
  body?: string | null
  labels?: Array<{ name?: string }>
}

function resolveGitHubIssuesRepo(env: Record<string, string | undefined> = process.env): string {
  const candidate = env.GITHUB_REPO?.trim()
  if (candidate && GITHUB_REPO_PATTERN.test(candidate)) {
    return candidate
  }
  return DEFAULT_GITHUB_REPO
}

function resolveGitHubIssuesConfig(
  env: Record<string, string | undefined> = process.env,
): GitHubIssuesConfig | null {
  const token = env.GITHUB_TOKEN?.trim()
  if (!token) return null
  return {
    token,
    repo: resolveGitHubIssuesRepo(env),
  }
}

/**
 * Builds a "prefill" result that points the user at a pre-filled GitHub "new issue"
 * URL, used whenever no server-side token is configured.
 */
function buildPrefillResult(params: {
  repo: string
  title: string
  body: string
  labels: readonly string[]
}): GitHubIssueSubmissionResult {
  const prefillUrl = toSafeHttpUrl(
    buildPrefilledGitHubIssueUrl({
      repo: params.repo,
      title: params.title,
      body: params.body,
      labels: params.labels,
    }),
  )

  if (!prefillUrl) {
    return {
      ok: false,
      reason: 'error',
      error: 'Could not prepare the GitHub issue link right now. Please try again.',
    }
  }

  return {
    ok: true,
    mode: 'prefill',
    issueUrl: prefillUrl,
  }
}

function buildGitHubHeaders(token: string): Record<string, string> {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'User-Agent': USER_AGENT,
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

async function githubRequest(
  url: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
): Promise<Response> {
  return fetchImpl(url, {
    ...init,
    signal: AbortSignal.timeout(GITHUB_API_TIMEOUT_MS),
  })
}

function resolveSafeIssueUrl(rawUrl: unknown, repo: string, issueNumber: number): string {
  if (typeof rawUrl === 'string') {
    const safe = toSafeHttpUrl(rawUrl)
    if (safe) return safe
  }
  return `https://github.com/${repo}/issues/${issueNumber}`
}

async function createGitHubIssue(params: {
  config: GitHubIssuesConfig
  title: string
  body: string
  labels: readonly string[]
  fetchImpl: typeof fetch
}): Promise<{ issueUrl: string; issueNumber: number }> {
  const { config, title, body, labels, fetchImpl } = params
  const createResponse = await githubRequest(
    `${GITHUB_API_BASE}/repos/${config.repo}/issues`,
    {
      method: 'POST',
      headers: buildGitHubHeaders(config.token),
      body: JSON.stringify({ title, body, labels }),
    },
    fetchImpl,
  )

  if (!createResponse.ok) {
    throw new Error(`GitHub issue creation failed (${createResponse.status})`)
  }

  const created = (await createResponse.json()) as { number?: unknown; html_url?: unknown }
  if (typeof created.number !== 'number') {
    throw new Error('GitHub issue response missing issue number')
  }

  return {
    issueNumber: created.number,
    issueUrl: resolveSafeIssueUrl(created.html_url, config.repo, created.number),
  }
}

async function findExistingOpenIssue(
  config: GitHubIssuesConfig,
  label: string,
  token: string,
  fetchImpl: typeof fetch,
): Promise<GitHubIssueSummary | null> {
  const searchQuery = `repo:${config.repo} is:issue is:open label:${label} "${token}"`
  const searchUrl = new URL(`${GITHUB_API_BASE}/search/issues`)
  searchUrl.searchParams.set('q', searchQuery)
  searchUrl.searchParams.set('per_page', '5')

  const response = await githubRequest(
    searchUrl.toString(),
    {
      method: 'GET',
      headers: buildGitHubHeaders(config.token),
    },
    fetchImpl,
  )

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error(`GitHub search API rejected credentials (${response.status})`)
    }
    return null
  }

  const data = (await response.json()) as { items?: unknown }
  if (!Array.isArray(data.items)) return null

  for (const rawItem of data.items) {
    if (rawItem === null || typeof rawItem !== 'object') continue
    const item = rawItem as Record<string, unknown>
    if (
      typeof item.number === 'number' &&
      typeof item.html_url === 'string' &&
      typeof item.body === 'string' &&
      item.body.includes(token)
    ) {
      const labels = Array.isArray(item.labels)
        ? (item.labels as Array<{ name?: string }>)
        : undefined
      return {
        number: item.number,
        html_url: item.html_url,
        body: item.body,
        labels,
      }
    }
  }

  return null
}

/**
 * The one path for every Submission: file it on GitHub when a token is configured,
 * otherwise hand back a pre-filled "new issue" link.
 */
export async function submitOrPrefillGitHubIssue(params: {
  title: string
  body: string
  labels: readonly string[]
  env?: Record<string, string | undefined>
  fetchImpl?: typeof fetch
  errorMessage: string
  logContext: string
  /** How to file on GitHub when a token is configured; by default, open a new issue. */
  file?: (config: GitHubIssuesConfig) => Promise<{ issueUrl: string; issueNumber: number }>
}): Promise<GitHubIssueSubmissionResult> {
  const env = params.env ?? process.env
  const config = resolveGitHubIssuesConfig(env)

  if (config) {
    try {
      const created = params.file
        ? await params.file(config)
        : await createGitHubIssue({
            config,
            title: params.title,
            body: params.body,
            labels: params.labels,
            fetchImpl: params.fetchImpl ?? globalThis.fetch,
          })
      return {
        ok: true,
        mode: 'github',
        issueUrl: created.issueUrl,
        issueNumber: created.issueNumber,
      }
    } catch (error) {
      console.error(`[${params.logContext}] GitHub issue creation failed:`, error)
      return {
        ok: false,
        reason: 'error',
        error: params.errorMessage,
      }
    }
  }

  return buildPrefillResult({
    repo: resolveGitHubIssuesRepo(env),
    title: params.title,
    body: params.body,
    labels: params.labels,
  })
}

export async function submitStationReportToGitHub(params: {
  config: GitHubIssuesConfig
  station: Station
  reason: StationReportReason
  reportedAt: string
  siteUrl: string
  details?: string
  fetchImpl?: typeof fetch
}): Promise<{ issueUrl: string; issueNumber: number }> {
  const { config, station, reason, reportedAt, siteUrl, details } = params
  const fetchImpl = params.fetchImpl ?? globalThis.fetch
  const headers = buildGitHubHeaders(config.token)
  const reasonLabel = stationReportGithubLabel(reason)
  const stationToken = `${STATION_REPORT_ID_TOKEN_PREFIX}${station.id}`

  const existing = await findExistingOpenIssue(
    config,
    STATION_REPORT_LABEL,
    stationToken,
    fetchImpl,
  )

  if (existing) {
    const commentBody = formatStationReportCommentBody({
      reason,
      reportedAt,
      details,
    })

    const commentResponse = await githubRequest(
      `${GITHUB_API_BASE}/repos/${config.repo}/issues/${existing.number}/comments`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({ body: commentBody }),
      },
      fetchImpl,
    )

    if (!commentResponse.ok) {
      throw new Error(`GitHub issue comment creation failed (${commentResponse.status})`)
    }

    const existingLabelNames = new Set(
      (existing.labels ?? [])
        .map((label) => label.name)
        .filter((name): name is string => typeof name === 'string'),
    )

    if (!existingLabelNames.has(reasonLabel)) {
      try {
        await githubRequest(
          `${GITHUB_API_BASE}/repos/${config.repo}/issues/${existing.number}/labels`,
          {
            method: 'POST',
            headers,
            body: JSON.stringify({ labels: [reasonLabel] }),
          },
          fetchImpl,
        )
      } catch {
        // Best-effort label sync: the comment itself was already recorded
      }
    }

    return {
      issueNumber: existing.number,
      issueUrl: resolveSafeIssueUrl(existing.html_url, config.repo, existing.number),
    }
  }

  return createGitHubIssue({
    config,
    title: formatStationReportIssueTitle(station.name, station.countryCode),
    body: formatStationReportIssueBody({
      station,
      reason,
      reportedAt,
      siteUrl,
      details,
    }),
    labels: [STATION_REPORT_LABEL, reasonLabel],
    fetchImpl,
  })
}
