import { describe, expect, it } from 'vitest'
import { buildPrefilledGitHubIssueUrl } from '@/domain/github-issues'
import {
  formatStationReportCommentBody,
  formatStationReportIssueBody,
  formatStationReportIssueTitle,
  MAX_REPORT_DETAILS_LENGTH,
  STATION_REPORT_LABEL,
  STATION_REPORT_REASON_META,
  STATION_REPORT_REASONS,
  validateStationReportInput,
} from '@/domain/report'

const sampleStation = {
  id: '018edc4f-1234-7000-8000-000000000001',
  name: 'Nova FM | Live',
  country: 'Brazil',
  countryCode: 'BR',
  streamUrl: 'https://stream.example.com/nova',
  logoUrl: 'https://nova.example.com/logo.png',
  homepageUrl: 'https://nova.example.com',
}

describe('validateStationReportInput', () => {
  it('accepts all five canonical report reasons and trims optional details', () => {
    for (const reason of STATION_REPORT_REASONS) {
      const result = validateStationReportInput({
        stationId: sampleStation.id,
        reason,
        details: '  Stream drops after 10 seconds \u0000 ',
      })

      expect(result).toEqual({
        stationId: sampleStation.id,
        reason,
        details: 'Stream drops after 10 seconds',
      })
    }
  })

  it('truncates details at MAX_REPORT_DETAILS_LENGTH', () => {
    const longText = 'a'.repeat(MAX_REPORT_DETAILS_LENGTH + 150)
    const result = validateStationReportInput({
      stationId: 'st-1',
      reason: 'incorrect_metadata',
      details: longText,
    })

    expect(result.details).toHaveLength(MAX_REPORT_DETAILS_LENGTH)
  })

  it('rejects invalid payloads, bad station IDs, and unknown reasons', () => {
    expect(() => validateStationReportInput(null)).toThrow('Invalid station report input')
    expect(() => validateStationReportInput([])).toThrow('Invalid station report input')
    expect(() =>
      validateStationReportInput({ stationId: '../bad', reason: 'stream_unavailable' }),
    ).toThrow('Invalid stationId')
    expect(() => validateStationReportInput({ stationId: 'st-1', reason: 'other_reason' })).toThrow(
      'Invalid report reason',
    )
    expect(() =>
      validateStationReportInput({ stationId: 'st-1', reason: 'wrong_logo', details: 123 }),
    ).toThrow('Invalid report details')
  })
})

describe('GitHub station report formatting', () => {
  it('formats a sanitized single-line issue title', () => {
    expect(formatStationReportIssueTitle('Nova\nFM\tRadio', 'br')).toBe(
      '[Station Report] Nova FM Radio (BR)',
    )
    expect(formatStationReportIssueTitle('Radio Zero', null)).toBe('[Station Report] Radio Zero')
  })

  it('formats issue body with station metadata table and escaped reporter details', () => {
    const body = formatStationReportIssueBody({
      station: sampleStation,
      reason: 'stream_unavailable',
      reportedAt: '2026-12-06T18:00:00.000Z',
      siteUrl: 'https://antenna.show',
      details: 'Audio cuts out <script>alert(1)</script>',
    })

    expect(body).toContain('`antenna-station:018edc4f-1234-7000-8000-000000000001`')
    expect(body).toContain('Nova FM \\| Live')
    expect(body).toContain('**Reason:** Stream unavailable')
    expect(body).toContain('&lt;script&gt;alert(1)&lt;/script&gt;')
  })

  it('formats follow-up comment body', () => {
    const comment = formatStationReportCommentBody({
      reason: 'wrong_logo',
      reportedAt: '2026-12-06T18:05:00.000Z',
      details: 'Logo shows old branding',
    })

    expect(comment).toContain('### Additional Community Report')
    expect(comment).toContain('**Reason:** Wrong logo')
    expect(comment).toContain('> Logo shows old branding')
  })

  it('builds a valid prefilled GitHub new-issue URL with labels and body', () => {
    const title = formatStationReportIssueTitle(sampleStation.name, sampleStation.countryCode)
    const body = formatStationReportIssueBody({
      station: sampleStation,
      reason: 'permanently_closed',
      reportedAt: '2026-12-06T18:10:00.000Z',
      siteUrl: 'https://antenna.show',
    })
    const url = buildPrefilledGitHubIssueUrl({
      repo: 'johnidm/antenna',
      title,
      body,
      labels: [STATION_REPORT_LABEL, STATION_REPORT_REASON_META.permanently_closed.githubLabel],
    })

    const parsed = new URL(url)
    expect(parsed.origin).toBe('https://github.com')
    expect(parsed.pathname).toBe('/johnidm/antenna/issues/new')
    expect(parsed.searchParams.get('title')).toBe('[Station Report] Nova FM | Live (BR)')
    expect(parsed.searchParams.get('labels')).toBe(
      `${STATION_REPORT_LABEL},${STATION_REPORT_REASON_META.permanently_closed.githubLabel}`,
    )
    expect(parsed.searchParams.get('body')).toContain(
      'antenna-station:018edc4f-1234-7000-8000-000000000001',
    )
  })
})
