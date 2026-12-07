import { SITE_URL } from '@/config/meta'
import type { GitHubIssueSubmissionResult } from '@/domain/github-issues'
import {
  formatStationReportIssueBody,
  formatStationReportIssueTitle,
  STATION_REPORT_LABEL,
  STATION_REPORT_REASON_META,
  type ValidatedStationReportInput,
} from '@/domain/report'
import {
  formatStationSubmissionIssueBody,
  formatStationSubmissionIssueTitle,
  STATION_SUBMISSION_LABEL,
  type ValidatedStationSubmissionInput,
} from '@/domain/station-submission'
import {
  formatSuggestionIssueBody,
  formatSuggestionIssueTitle,
  SUGGESTION_LABEL,
  type ValidatedSuggestionInput,
} from '@/domain/suggestion'
import {
  buildPrefillResult,
  resolveGitHubIssuesConfig,
  resolveGitHubIssuesRepo,
  submitOrPrefillGitHubIssue,
  submitStationReportToGitHub,
} from '@/server/github-issues.server'
import { getStationById } from '@/server/repositories/stations.server'

type CommunitySubmissionOptions = {
  env?: Record<string, string | undefined>
  fetchImpl?: typeof fetch
  now?: () => Date
}

export async function submitStationReportForUi(
  input: ValidatedStationReportInput,
  options: CommunitySubmissionOptions = {},
): Promise<GitHubIssueSubmissionResult> {
  const env = options.env ?? process.env

  let station: Awaited<ReturnType<typeof getStationById>>
  try {
    station = await getStationById(input.stationId)
  } catch (error) {
    console.error('[submitStationReportForUi] Failed to look up station:', error)
    return {
      ok: false,
      reason: 'error',
      error: 'Could not load station details right now. Please try again.',
    }
  }

  if (!station) {
    return {
      ok: false,
      reason: 'not_found',
      error: 'Station not found',
    }
  }

  const reportedAt = (options.now ? options.now() : new Date()).toISOString()

  const githubConfig = resolveGitHubIssuesConfig(env)
  if (githubConfig) {
    try {
      const submitted = await submitStationReportToGitHub({
        config: githubConfig,
        station,
        reason: input.reason,
        reportedAt,
        siteUrl: SITE_URL,
        details: input.details,
        fetchImpl: options.fetchImpl,
      })

      return {
        ok: true,
        mode: 'github',
        issueUrl: submitted.issueUrl,
        issueNumber: submitted.issueNumber,
      }
    } catch (error) {
      console.error('[submitStationReportForUi] GitHub report submission failed:', error)
      return {
        ok: false,
        reason: 'error',
        error: 'Could not submit your report right now. Please try again later.',
      }
    }
  }

  return buildPrefillResult({
    repo: resolveGitHubIssuesRepo(env),
    title: formatStationReportIssueTitle(station.name, station.countryCode),
    body: formatStationReportIssueBody({
      station,
      reason: input.reason,
      reportedAt,
      siteUrl: SITE_URL,
      details: input.details,
    }),
    labels: [STATION_REPORT_LABEL, STATION_REPORT_REASON_META[input.reason].githubLabel],
  })
}

export async function submitNewStationForUi(
  input: ValidatedStationSubmissionInput,
  options: CommunitySubmissionOptions = {},
): Promise<GitHubIssueSubmissionResult> {
  const submittedAt = (options.now ? options.now() : new Date()).toISOString()
  const title = formatStationSubmissionIssueTitle(input.name, input.country)
  const body = formatStationSubmissionIssueBody(input, submittedAt)

  return submitOrPrefillGitHubIssue({
    title,
    body,
    labels: [STATION_SUBMISSION_LABEL],
    env: options.env,
    fetchImpl: options.fetchImpl,
    errorMessage: 'Could not submit the station right now. Please try again later.',
    logContext: 'submitNewStationForUi',
  })
}

export async function submitSuggestionForUi(
  input: ValidatedSuggestionInput,
  options: CommunitySubmissionOptions = {},
): Promise<GitHubIssueSubmissionResult> {
  const submittedAt = (options.now ? options.now() : new Date()).toISOString()
  const title = formatSuggestionIssueTitle(input.message)
  const body = formatSuggestionIssueBody(input, submittedAt)

  return submitOrPrefillGitHubIssue({
    title,
    body,
    labels: [SUGGESTION_LABEL],
    env: options.env,
    fetchImpl: options.fetchImpl,
    errorMessage: 'Could not send your suggestion right now. Please try again later.',
    logContext: 'submitSuggestionForUi',
  })
}
