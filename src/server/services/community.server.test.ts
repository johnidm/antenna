import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeDb, setDbForTesting } from '@/server/db.server'
import {
  submitNewStationForUi,
  submitStationReportForUi,
  submitSuggestionForUi,
} from '@/server/services/community.server'

function createInMemoryStationsDb(): DatabaseSync {
  const sqlite = new DatabaseSync(':memory:')
  sqlite.exec(`
    CREATE TABLE radio_station (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_lower TEXT NOT NULL,
      country TEXT,
      country_code TEXT,
      language TEXT,
      stream_url TEXT UNIQUE,
      homepage_url TEXT,
      logo_url TEXT,
      tags TEXT NOT NULL DEFAULT '[]',
      deleted_at TEXT
    );
  `)

  sqlite
    .prepare(
      `INSERT INTO radio_station
        (id, name, name_lower, country, country_code, language, stream_url, homepage_url, logo_url, tags, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      'st-1',
      'Nova FM',
      'nova fm',
      'Brazil',
      'BR',
      'portuguese',
      'https://stream.example.com/nova',
      'https://nova.example.com',
      'https://nova.example.com/logo.png',
      '["jazz","mpb"]',
      null,
    )

  sqlite
    .prepare(
      `INSERT INTO radio_station
        (id, name, name_lower, country, country_code, language, stream_url, homepage_url, logo_url, tags, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      'st-deleted',
      'Old FM',
      'old fm',
      'Brazil',
      'BR',
      'portuguese',
      'https://stream.example.com/old',
      null,
      null,
      '[]',
      '2026-12-01T00:00:00.000Z',
    )

  return sqlite
}

describe('submitStationReportForUi', () => {
  let sqlite: DatabaseSync

  beforeEach(() => {
    sqlite = createInMemoryStationsDb()
    setDbForTesting(sqlite)
  })

  afterEach(() => {
    closeDb()
    vi.restoreAllMocks()
  })

  it('returns not_found for missing or soft-deleted stations', async () => {
    expect(
      await submitStationReportForUi(
        { stationId: 'st-missing', reason: 'stream_unavailable' },
        { env: {} },
      ),
    ).toEqual({ ok: false, reason: 'not_found', error: 'Station not found' })

    expect(
      await submitStationReportForUi(
        { stationId: 'st-deleted', reason: 'permanently_closed' },
        { env: {} },
      ),
    ).toEqual({ ok: false, reason: 'not_found', error: 'Station not found' })
  })

  it('creates a new GitHub issue when GITHUB_TOKEN is set and no open issue exists', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            number: 42,
            html_url: 'https://github.com/johnidm/antenna/issues/42',
          }),
          { status: 201, headers: { 'content-type': 'application/json' } },
        ),
      )

    const result = await submitStationReportForUi(
      {
        stationId: 'st-1',
        reason: 'stream_unavailable',
        details: 'No audio since morning',
      },
      {
        env: { GITHUB_TOKEN: 'ghp_test_token', GITHUB_REPORTS_REPO: 'johnidm/antenna' },
        fetchImpl: fetchMock as unknown as typeof fetch,
        now: () => new Date('2026-12-06T18:30:00.000Z'),
      },
    )

    expect(result).toEqual({
      ok: true,
      mode: 'github',
      issueNumber: 42,
      issueUrl: 'https://github.com/johnidm/antenna/issues/42',
    })

    expect(fetchMock).toHaveBeenCalledTimes(2)
    const [createUrl, createInit] = fetchMock.mock.calls[1] as [string, RequestInit]
    expect(createUrl).toBe('https://api.github.com/repos/johnidm/antenna/issues')
    expect(createInit.method).toBe('POST')
    const createPayload = JSON.parse(String(createInit.body)) as {
      title: string
      body: string
      labels: string[]
    }
    expect(createPayload.title).toBe('[Station Report] Nova FM (BR)')
    expect(createPayload.labels).toEqual(['station-report', 'report:stream-unavailable'])
    expect(createPayload.body).toContain('antenna-station:st-1')
  })

  it('appends a comment and missing reason label when an open issue already exists', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                number: 42,
                html_url: 'https://github.com/johnidm/antenna/issues/42',
                body: '| Station ID | `antenna-station:st-1` |',
                labels: [{ name: 'station-report' }, { name: 'report:stream-unavailable' }],
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: 999 }), {
          status: 201,
          headers: { 'content-type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ name: 'report:wrong-logo' }]), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )

    const result = await submitStationReportForUi(
      {
        stationId: 'st-1',
        reason: 'wrong_logo',
        details: 'Logo is outdated',
      },
      {
        env: { GITHUB_TOKEN: 'ghp_test_token' },
        fetchImpl: fetchMock as unknown as typeof fetch,
        now: () => new Date('2026-12-06T18:35:00.000Z'),
      },
    )

    expect(result).toEqual({
      ok: true,
      mode: 'github',
      issueNumber: 42,
      issueUrl: 'https://github.com/johnidm/antenna/issues/42',
    })

    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'https://api.github.com/repos/johnidm/antenna/issues/42/comments',
    )
    expect(fetchMock.mock.calls[2]?.[0]).toBe(
      'https://api.github.com/repos/johnidm/antenna/issues/42/labels',
    )
  })

  it('falls back to a pre-filled GitHub issue URL when GITHUB_TOKEN is not set', async () => {
    const result = await submitStationReportForUi(
      { stationId: 'st-1', reason: 'incorrect_station' },
      { env: {}, now: () => new Date('2026-12-06T18:45:00.000Z') },
    )

    expect(result.ok).toBe(true)
    if (result.ok && result.mode === 'prefill') {
      const url = new URL(result.issueUrl)
      expect(url.origin).toBe('https://github.com')
      expect(url.pathname).toBe('/johnidm/antenna/issues/new')
      expect(url.searchParams.get('labels')).toBe('station-report,report:incorrect-station')
      expect(url.searchParams.get('body')).toContain('antenna-station:st-1')
    } else {
      throw new Error(`Expected prefill mode, got ${JSON.stringify(result)}`)
    }
  })

  it('returns a sanitized error without leaking tokens if GitHub API rejects the request', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('Unauthorized', { status: 401 }))

    const result = await submitStationReportForUi(
      { stationId: 'st-1', reason: 'stream_unavailable' },
      {
        env: { GITHUB_TOKEN: 'ghp_super_secret_token_123' },
        fetchImpl: fetchMock as unknown as typeof fetch,
      },
    )

    expect(result).toEqual({
      ok: false,
      reason: 'error',
      error: 'Could not submit your report right now. Please try again later.',
    })
    expect(JSON.stringify(result)).not.toContain('ghp_super_secret_token_123')
    expect(errorSpy).toHaveBeenCalled()
  })
})

describe('submitNewStationForUi', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates a new labeled GitHub issue when GITHUB_TOKEN is set', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          number: 88,
          html_url: 'https://github.com/johnidm/antenna/issues/88',
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      ),
    )

    const result = await submitNewStationForUi(
      {
        name: 'Rádio Aurora',
        streamUrl: 'https://stream.example.com/aurora',
        country: 'Brazil',
        genre: 'Jazz',
        homepageUrl: 'https://aurora.example.com/',
        logoUrl: 'https://aurora.example.com/logo.png',
      },
      {
        env: { GITHUB_TOKEN: 'ghp_test_token', GITHUB_REPORTS_REPO: 'johnidm/antenna' },
        fetchImpl: fetchMock as unknown as typeof fetch,
        now: () => new Date('2026-12-06T18:50:00.000Z'),
      },
    )

    expect(result).toEqual({
      ok: true,
      mode: 'github',
      issueNumber: 88,
      issueUrl: 'https://github.com/johnidm/antenna/issues/88',
    })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.github.com/repos/johnidm/antenna/issues')
    expect(init.method).toBe('POST')
    const payload = JSON.parse(String(init.body)) as {
      title: string
      body: string
      labels: string[]
    }
    expect(payload.title).toBe('[Station Submission] Rádio Aurora (Brazil)')
    expect(payload.labels).toEqual(['station-submission'])
    expect(payload.body).toContain('`https://stream.example.com/aurora`')
    expect(payload.body).toContain('| Genre | Jazz |')
  })

  it('falls back to a pre-filled GitHub issue URL when GITHUB_TOKEN is unset', async () => {
    const result = await submitNewStationForUi(
      {
        name: 'Radio Minimal',
        streamUrl: 'https://stream.example.com/minimal',
        country: 'France',
        genre: 'Electronic',
      },
      { env: {}, now: () => new Date('2026-12-06T18:55:00.000Z') },
    )

    expect(result.ok).toBe(true)
    if (result.ok && result.mode === 'prefill') {
      const url = new URL(result.issueUrl)
      expect(url.origin).toBe('https://github.com')
      expect(url.pathname).toBe('/johnidm/antenna/issues/new')
      expect(url.searchParams.get('title')).toBe('[Station Submission] Radio Minimal (France)')
      expect(url.searchParams.get('labels')).toBe('station-submission')
      expect(url.searchParams.get('body')).toContain('`https://stream.example.com/minimal`')
    } else {
      throw new Error(`Expected prefill mode, got ${JSON.stringify(result)}`)
    }
  })

  it('sanitizes errors if GitHub API rejects a station submission', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response('Server Error', { status: 500 }))

    const result = await submitNewStationForUi(
      {
        name: 'Radio Error',
        streamUrl: 'https://stream.example.com/err',
        country: 'Brazil',
        genre: 'Rock',
      },
      {
        env: { GITHUB_TOKEN: 'ghp_secret_999' },
        fetchImpl: fetchMock as unknown as typeof fetch,
      },
    )

    expect(result).toEqual({
      ok: false,
      reason: 'error',
      error: 'Could not submit the station right now. Please try again later.',
    })
    expect(JSON.stringify(result)).not.toContain('ghp_secret_999')
    expect(errorSpy).toHaveBeenCalled()
  })
})

describe('submitSuggestionForUi', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('creates a new labeled GitHub issue when GITHUB_TOKEN is set', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          number: 105,
          html_url: 'https://github.com/johnidm/antenna/issues/105',
        }),
        { status: 201, headers: { 'content-type': 'application/json' } },
      ),
    )

    const result = await submitSuggestionForUi(
      { message: 'Add a sleep timer\n30 minute option please' },
      {
        env: { GITHUB_TOKEN: 'ghp_test_token', GITHUB_REPORTS_REPO: 'johnidm/antenna' },
        fetchImpl: fetchMock as unknown as typeof fetch,
        now: () => new Date('2026-12-06T19:50:00.000Z'),
      },
    )

    expect(result).toEqual({
      ok: true,
      mode: 'github',
      issueNumber: 105,
      issueUrl: 'https://github.com/johnidm/antenna/issues/105',
    })

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.github.com/repos/johnidm/antenna/issues')
    const payload = JSON.parse(String(init.body)) as {
      title: string
      body: string
      labels: string[]
    }
    expect(payload.title).toBe('[Suggestion] Add a sleep timer')
    expect(payload.labels).toEqual(['suggestion'])
    expect(payload.body).toContain('> Add a sleep timer')
  })

  it('falls back to a pre-filled GitHub issue URL when GITHUB_TOKEN is unset', async () => {
    const result = await submitSuggestionForUi(
      { message: 'Dark mode contrast tweak' },
      { env: {}, now: () => new Date('2026-12-06T19:52:00.000Z') },
    )

    expect(result.ok).toBe(true)
    if (result.ok && result.mode === 'prefill') {
      const url = new URL(result.issueUrl)
      expect(url.pathname).toBe('/johnidm/antenna/issues/new')
      expect(url.searchParams.get('labels')).toBe('suggestion')
      expect(url.searchParams.get('title')).toBe('[Suggestion] Dark mode contrast tweak')
    } else {
      throw new Error(`Expected prefill mode, got ${JSON.stringify(result)}`)
    }
  })
})
