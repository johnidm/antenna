// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Station } from '@/domain/station'

const { submitStationReportMock } = vi.hoisted(() => ({
  submitStationReportMock: vi.fn(),
}))

vi.mock('@/functions/community.functions', () => ({
  submitStationReport: submitStationReportMock,
  submitNewStation: vi.fn(),
}))

import { ReportStationDialog } from '@/features/community/components/ReportStationDialog'

const sampleStation: Station = {
  id: 'st-1',
  name: 'Nova FM',
  slug: 'nova-fm',
  country: 'Brazil',
  countryCode: 'BR',
  language: 'portuguese',
  streamUrl: 'https://stream.example.com/nova',
  homepageUrl: 'https://nova.example.com',
  logoUrl: 'https://nova.example.com/logo.png',
  tags: ['jazz'],
}

function setTextareaValue(textarea: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
  setter?.call(textarea, value)
  textarea.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('ReportStationDialog', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    submitStationReportMock.mockReset()
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    vi.restoreAllMocks()
  })

  it('renders every canonical reason and submits a GitHub report with optional details', async () => {
    const onClose = vi.fn()
    submitStationReportMock.mockResolvedValueOnce({
      ok: true,
      mode: 'github',
      issueNumber: 17,
      issueUrl: 'https://github.com/johnidm/antenna/issues/17',
    })

    act(() => {
      root.render(
        <ReportStationDialog
          station={sampleStation}
          defaultReason="stream_unavailable"
          onClose={onClose}
        />,
      )
    })

    expect(container.textContent).toContain('Stream unavailable')
    expect(container.textContent).toContain('Incorrect station')
    expect(container.textContent).toContain('Incorrect metadata')
    expect(container.textContent).toContain(
      'Wrong name, logo, country, language, tags, or homepage link.',
    )
    expect(container.textContent).not.toContain('Wrong logo')
    expect(container.textContent).not.toContain('Station permanently closed')

    const textarea = container.querySelector('textarea[name="details"]') as HTMLTextAreaElement
    act(() => {
      setTextareaValue(textarea, 'Timed out twice today')
    })

    const form = container.querySelector('form') as HTMLFormElement
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(submitStationReportMock).toHaveBeenCalledWith({
      data: {
        stationId: 'st-1',
        reason: 'stream_unavailable',
        details: 'Timed out twice today',
      },
    })

    expect(container.textContent).toContain('Report submitted')
    expect(container.textContent).toContain('View issue #17 on GitHub')
  })

  it('renders the prefill fallback link when GITHUB_TOKEN is not configured', async () => {
    const onClose = vi.fn()
    submitStationReportMock.mockResolvedValueOnce({
      ok: true,
      mode: 'prefill',
      issueUrl: 'https://github.com/johnidm/antenna/issues/new?title=test',
    })

    act(() => {
      root.render(<ReportStationDialog station={sampleStation} onClose={onClose} />)
    })

    const metadataRadio = container.querySelector(
      'input[type="radio"][value="incorrect_metadata"]',
    ) as HTMLInputElement
    act(() => {
      metadataRadio.click()
    })

    const form = container.querySelector('form') as HTMLFormElement
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    const link = container.querySelector('a[href*="github.com/johnidm/antenna/issues/new"]')
    expect(link).not.toBeNull()
    expect(container.textContent).toContain('Continue on GitHub')
  })

  it('shows inline error alert on failure and closes on Escape key', async () => {
    const onClose = vi.fn()
    submitStationReportMock.mockResolvedValueOnce({
      ok: false,
      reason: 'error',
      error: 'Could not submit your report right now.',
    })

    act(() => {
      root.render(
        <ReportStationDialog
          station={sampleStation}
          defaultReason="incorrect_metadata"
          onClose={onClose}
        />,
      )
    })

    const form = container.querySelector('form') as HTMLFormElement
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Could not submit your report right now.',
    )

    act(() => {
      setTextareaValue(container.querySelector('textarea') as HTMLTextAreaElement, 'Still broken')
    })
    expect(container.querySelector('[role="alert"]')).toBeNull()

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
