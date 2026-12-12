// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { submitNewStationMock, availabilityMock, extractMock } = vi.hoisted(() => ({
  submitNewStationMock: vi.fn(),
  availabilityMock: vi.fn(),
  extractMock: vi.fn(),
}))

vi.mock('@/functions/community.functions', () => ({
  submitStationReport: vi.fn(),
  submitNewStation: submitNewStationMock,
  getStationExtractionAvailability: availabilityMock,
  extractStationDetails: extractMock,
}))

vi.mock('@/hooks/useCountries', () => ({
  useCountries: () => [
    { name: 'Argentina', code: 'AR', stationCount: 50 },
    { name: 'Australia', code: 'AU', stationCount: 40 },
    { name: 'Belgium', code: 'BE', stationCount: 30 },
    { name: 'Brazil', code: 'BR', stationCount: 120 },
    { name: 'Canada', code: 'CA', stationCount: 90 },
    { name: 'France', code: 'FR', stationCount: 95 },
  ],
}))

import { SubmitStationDialog } from '@/features/community/components/SubmitStationDialog'

function setInputValue(input: HTMLInputElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
  setter?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

function selectSingleOption(
  container: HTMLDivElement,
  comboboxIndex: number,
  searchPlaceholder: string,
  query: string,
): void {
  const triggers = container.querySelectorAll('button[role="combobox"]')
  const trigger = triggers[comboboxIndex] as HTMLButtonElement
  act(() => {
    trigger.click()
  })
  const searchInput = container.querySelector(
    `input[placeholder="${searchPlaceholder}"]`,
  ) as HTMLInputElement
  act(() => {
    setInputValue(searchInput, query)
  })
  const optionBtn = container.querySelector('[role="listbox"] [role="option"]') as HTMLButtonElement
  act(() => {
    optionBtn.click()
  })
}

function selectMultipleGenres(container: HTMLDivElement, queries: string[]): void {
  const triggers = container.querySelectorAll('button[role="combobox"]')
  const genreTrigger = triggers[1] as HTMLButtonElement
  act(() => {
    genreTrigger.click()
  })

  for (const query of queries) {
    const searchInput = container.querySelector(
      'input[placeholder="Search or add genres..."]',
    ) as HTMLInputElement
    act(() => {
      setInputValue(searchInput, query)
    })
    const optionBtn = container.querySelector(
      '[role="listbox"] [role="option"]',
    ) as HTMLButtonElement
    act(() => {
      optionBtn.click()
    })
  }

  // Close dropdown
  act(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
  })
}

describe('SubmitStationDialog', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    submitNewStationMock.mockReset()
    extractMock.mockReset()
    availabilityMock.mockReset().mockResolvedValue({ available: false })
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

  it('renders all 6 fields with searchable country and multi-select genre tags, and submits to GitHub', async () => {
    const onClose = vi.fn()
    submitNewStationMock.mockResolvedValueOnce({
      ok: true,
      mode: 'github',
      issueNumber: 91,
      issueUrl: 'https://github.com/johnidm/antenna/issues/91',
    })

    act(() => {
      root.render(<SubmitStationDialog onClose={onClose} />)
    })

    const nameInput = container.querySelector('input[name="name"]') as HTMLInputElement
    const streamInput = container.querySelector('input[name="streamUrl"]') as HTMLInputElement
    const comboboxes = container.querySelectorAll('button[role="combobox"]')
    const websiteInput = container.querySelector('input[name="homepageUrl"]') as HTMLInputElement
    const logoInput = container.querySelector('input[name="logoUrl"]') as HTMLInputElement

    expect(nameInput).not.toBeNull()
    expect(streamInput).not.toBeNull()
    expect(comboboxes).toHaveLength(2)
    expect(websiteInput).not.toBeNull()
    expect(logoInput).not.toBeNull()

    act(() => {
      setInputValue(nameInput, 'Rádio Aurora')
      setInputValue(streamInput, 'https://stream.example.com/aurora')
      setInputValue(websiteInput, 'https://aurora.example.com')
      setInputValue(logoInput, 'https://aurora.example.com/logo.png')
    })

    selectSingleOption(container, 0, 'Search countries...', 'Brazil')
    selectMultipleGenres(container, ['Jazz', 'Indie', 'MPB'])

    // Each selected genre renders as a separate removable tag
    expect(container.querySelector('button[aria-label="Remove jazz"]')).not.toBeNull()
    expect(container.querySelector('button[aria-label="Remove indie"]')).not.toBeNull()
    expect(container.querySelector('button[aria-label="Remove mpb"]')).not.toBeNull()

    const form = container.querySelector('form') as HTMLFormElement
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(submitNewStationMock).toHaveBeenCalledWith({
      data: {
        name: 'Rádio Aurora',
        streamUrl: 'https://stream.example.com/aurora',
        country: 'Brazil',
        genre: 'jazz, indie, mpb',
        homepageUrl: 'https://aurora.example.com',
        logoUrl: 'https://aurora.example.com/logo.png',
      },
    })

    expect(container.textContent).toContain('Station submitted')
    expect(container.textContent).toContain('View issue #91 on GitHub')
  })

  it('validates streaming URL protocol and shows prefill link fallback when GITHUB_TOKEN is unset', async () => {
    submitNewStationMock.mockResolvedValueOnce({
      ok: true,
      mode: 'prefill',
      issueUrl: 'https://github.com/johnidm/antenna/issues/new?labels=station-submission',
    })

    act(() => {
      root.render(<SubmitStationDialog onClose={vi.fn()} />)
    })

    const nameInput = container.querySelector('input[name="name"]') as HTMLInputElement
    const streamInput = container.querySelector('input[name="streamUrl"]') as HTMLInputElement
    const form = container.querySelector('form') as HTMLFormElement

    // Reject non-HTTP streaming URL client-side before invoking server
    act(() => {
      setInputValue(nameInput, 'Bad URL Station')
      setInputValue(streamInput, 'ftp://stream.example.com/live')
    })
    selectSingleOption(container, 0, 'Search countries...', 'France')
    selectMultipleGenres(container, ['Rock'])

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(submitNewStationMock).not.toHaveBeenCalled()
    expect(container.querySelector('[role="alert"]')?.textContent).toContain(
      'Streaming URL must be a valid http:// or https:// URL.',
    )

    // Fix URL and submit without optional fields
    act(() => {
      setInputValue(streamInput, 'https://stream.example.com/live')
    })

    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(submitNewStationMock).toHaveBeenCalledWith({
      data: {
        name: 'Bad URL Station',
        streamUrl: 'https://stream.example.com/live',
        country: 'France',
        genre: 'rock',
      },
    })
    expect(container.textContent).toContain('Continue on GitHub')
  })

  it('closes an open select dropdown first on Escape, then closes the modal on a second Escape', () => {
    const onClose = vi.fn()
    act(() => {
      root.render(<SubmitStationDialog onClose={onClose} />)
    })

    const trigger = container.querySelector('button[role="combobox"]') as HTMLButtonElement
    act(() => {
      trigger.click()
    })
    expect(container.querySelector('[role="listbox"]')).not.toBeNull()

    // First Escape closes only the dropdown
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(container.querySelector('[role="listbox"]')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()

    // Second Escape closes the dialog
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  async function renderWithAi(): Promise<void> {
    availabilityMock.mockResolvedValue({ available: true })
    await act(async () => {
      root.render(<SubmitStationDialog onClose={vi.fn()} />)
    })
  }

  async function extract(content: string): Promise<void> {
    const textarea = container.querySelector('textarea') as HTMLTextAreaElement
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
    act(() => {
      setter?.call(textarea, content)
      textarea.dispatchEvent(new Event('input', { bubbles: true }))
    })
    const button = [...container.querySelectorAll('button')].find(
      (item) => item.textContent === 'Fill form',
    ) as HTMLButtonElement
    await act(async () => {
      button.click()
    })
  }

  const field = (name: string) =>
    container.querySelector(`input[name="${name}"]`) as HTMLInputElement

  it('hides the AI section when no model is configured', async () => {
    await act(async () => {
      root.render(<SubmitStationDialog onClose={vi.fn()} />)
    })
    expect(container.querySelector('textarea')).toBeNull()
  })

  it('fills the found fields, keeps typed values and does not submit', async () => {
    extractMock.mockResolvedValue({
      ok: true,
      station: { name: 'Radio Aurora', country: 'Brazil', genres: ['jazz'] },
      unreadableUrls: ['https://down.example.com/'],
    })
    await renderWithAi()
    expect(container.querySelector('textarea')?.maxLength).toBe(1000)
    act(() => {
      setInputValue(field('homepageUrl'), 'https://typed.example.com')
    })

    await extract('Radio Aurora')

    expect(extractMock).toHaveBeenCalledWith({ data: { content: 'Radio Aurora' } })
    expect(field('name').value).toBe('Radio Aurora')
    expect(field('homepageUrl').value).toBe('https://typed.example.com')
    expect(container.querySelector('button[aria-label="Remove jazz"]')).not.toBeNull()
    expect(container.textContent).toContain('Form filled. Check everything before submitting.')
    expect(container.textContent).toContain('Could not open: https://down.example.com/')
    expect(submitNewStationMock).not.toHaveBeenCalled()
  })

  it('shows an extraction error and leaves the form alone', async () => {
    extractMock.mockResolvedValue({ ok: false, error: 'No luck' })
    await renderWithAi()
    await extract('Radio Aurora')

    expect(container.querySelector('[role="alert"]')?.textContent).toContain('No luck')
    expect(field('name').value).toBe('')
  })

  it('submits with only station name, country and genre', async () => {
    submitNewStationMock.mockResolvedValueOnce({
      ok: true,
      mode: 'github',
      issueNumber: 92,
      issueUrl: 'https://github.com/johnidm/antenna/issues/92',
    })
    act(() => {
      root.render(<SubmitStationDialog onClose={vi.fn()} />)
    })

    act(() => {
      setInputValue(field('name'), 'Radio Minimal')
    })
    selectSingleOption(container, 0, 'Search countries...', 'France')
    selectMultipleGenres(container, ['Rock'])
    await act(async () => {
      container
        .querySelector('form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(submitNewStationMock).toHaveBeenCalledWith({
      data: { name: 'Radio Minimal', country: 'France', genre: 'rock' },
    })
  })
})
