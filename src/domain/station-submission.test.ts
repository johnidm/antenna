import { describe, expect, it } from 'vitest'
import { buildPrefilledGitHubIssueUrl } from '@/domain/github-issues'
import {
  formatStationSubmissionIssueBody,
  formatStationSubmissionIssueTitle,
  STATION_SUBMISSION_LABEL,
  validateStationSubmissionInput,
} from '@/domain/station-submission'

describe('validateStationSubmissionInput', () => {
  it('validates required and optional fields and normalizes URLs', () => {
    const result = validateStationSubmissionInput({
      name: '  Rádio Aurora  ',
      streamUrl: 'https://stream.example.com/aurora',
      country: '  Brazil ',
      genre: ' Jazz ',
      homepageUrl: 'https://aurora.example.com',
      logoUrl: 'https://aurora.example.com/logo.png',
    })

    expect(result).toEqual({
      name: 'Rádio Aurora',
      streamUrl: 'https://stream.example.com/aurora',
      country: 'Brazil',
      genre: 'Jazz',
      homepageUrl: 'https://aurora.example.com/',
      logoUrl: 'https://aurora.example.com/logo.png',
    })
  })

  it('omits blank optional Website and Logo fields', () => {
    const result = validateStationSubmissionInput({
      name: 'Radio Minimal',
      streamUrl: 'http://stream.example.com/minimal',
      country: 'France',
      genre: 'Electronic',
      homepageUrl: '   ',
      logoUrl: '',
    })

    expect(result).toEqual({
      name: 'Radio Minimal',
      streamUrl: 'http://stream.example.com/minimal',
      country: 'France',
      genre: 'Electronic',
    })
  })

  it('needs only name, country and genre', () => {
    const input = validateStationSubmissionInput({
      name: 'Radio Minimal',
      streamUrl: '  ',
      country: 'France',
      genre: 'rock',
    })

    expect(input).toEqual({ name: 'Radio Minimal', country: 'France', genre: 'rock' })
    expect(formatStationSubmissionIssueBody(input, '2026-12-06T18:30:00.000Z')).toContain(
      '| Streaming URL | — |',
    )
    for (const missing of ['name', 'country', 'genre']) {
      expect(() => validateStationSubmissionInput({ ...input, [missing]: '' })).toThrow(
        `${missing} is required`,
      )
    }
  })

  it('rejects missing required fields and non-HTTP URLs', () => {
    expect(() => validateStationSubmissionInput(null)).toThrow('Invalid station submission input')
    expect(() =>
      validateStationSubmissionInput({
        name: '   ',
        streamUrl: 'https://stream.example.com/live',
        country: 'Brazil',
        genre: 'Jazz',
      }),
    ).toThrow('name is required')
    expect(() =>
      validateStationSubmissionInput({
        name: 'Bad Stream',
        streamUrl: 'javascript:alert(1)',
        country: 'Brazil',
        genre: 'Jazz',
      }),
    ).toThrow(/Invalid streamUrl/)
    expect(() =>
      validateStationSubmissionInput({
        name: 'Bad Website',
        streamUrl: 'https://stream.example.com/live',
        country: 'Brazil',
        genre: 'Jazz',
        homepageUrl: 'ftp://example.com',
      }),
    ).toThrow(/Invalid homepageUrl/)
    expect(() =>
      validateStationSubmissionInput({
        name: 'Bad Logo',
        streamUrl: 'https://stream.example.com/live',
        country: 'Brazil',
        genre: 'Jazz',
        logoUrl: 'not-a-url',
      }),
    ).toThrow(/Invalid logoUrl/)
  })
})

describe('station submission GitHub issue formatting', () => {
  it('formats title, markdown table body, and pre-filled GitHub issue URL', () => {
    const input = validateStationSubmissionInput({
      name: 'Aurora | FM',
      streamUrl: 'https://stream.example.com/aurora',
      country: 'Brazil',
      genre: 'Jazz, MPB',
      homepageUrl: 'https://aurora.example.com',
    })

    const title = formatStationSubmissionIssueTitle(input.name, input.country)
    expect(title).toBe('[Station Submission] Aurora | FM (Brazil)')

    const body = formatStationSubmissionIssueBody(input, '2026-12-06T18:30:00.000Z')
    expect(body).toContain('### New Station Submission')
    expect(body).toContain('Aurora \\| FM')
    expect(body).toContain('`https://stream.example.com/aurora`')
    expect(body).toContain('| Country | Brazil |')
    expect(body).toContain('| Genre | Jazz, MPB |')
    expect(body).toContain('| Website | `https://aurora.example.com/` |')
    expect(body).toContain('| Logo | — |')

    const url = new URL(
      buildPrefilledGitHubIssueUrl({
        title,
        body,
        labels: [STATION_SUBMISSION_LABEL],
      }),
    )
    expect(url.origin).toBe('https://github.com')
    expect(url.pathname).toBe('/johnidm/antenna/issues/new')
    expect(url.searchParams.get('labels')).toBe('station-submission')
    expect(url.searchParams.get('title')).toBe(title)
  })
})
