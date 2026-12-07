// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { submitSuggestionMock } = vi.hoisted(() => ({
  submitSuggestionMock: vi.fn(),
}))

vi.mock('@/functions/community.functions', () => ({
  submitStationReport: vi.fn(),
  submitNewStation: vi.fn(),
  submitSuggestion: submitSuggestionMock,
}))

import { SuggestionDialog } from '@/features/community/components/SuggestionDialog'

function setTextareaValue(textarea: HTMLTextAreaElement, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set
  setter?.call(textarea, value)
  textarea.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('SuggestionDialog', () => {
  let container: HTMLDivElement
  let root: Root

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    submitSuggestionMock.mockReset()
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

  it('submits a suggestion message to GitHub and displays the confirmation issue link', async () => {
    submitSuggestionMock.mockResolvedValueOnce({
      ok: true,
      mode: 'github',
      issueNumber: 120,
      issueUrl: 'https://github.com/johnidm/antenna/issues/120',
    })

    act(() => {
      root.render(<SuggestionDialog onClose={vi.fn()} />)
    })

    const textarea = container.querySelector('textarea[name="message"]') as HTMLTextAreaElement
    expect(textarea).not.toBeNull()

    act(() => {
      setTextareaValue(textarea, 'Add a sleep timer option to the player')
    })

    const form = container.querySelector('form') as HTMLFormElement
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(submitSuggestionMock).toHaveBeenCalledWith({
      data: { message: 'Add a sleep timer option to the player' },
    })
    expect(container.textContent).toContain('Suggestion sent')
    expect(container.textContent).toContain('View issue #120 on GitHub')
  })

  it('shows prefill fallback link when GITHUB_TOKEN is unset and closes on Escape', async () => {
    const onClose = vi.fn()
    submitSuggestionMock.mockResolvedValueOnce({
      ok: true,
      mode: 'prefill',
      issueUrl: 'https://github.com/johnidm/antenna/issues/new?labels=suggestion',
    })

    act(() => {
      root.render(<SuggestionDialog onClose={onClose} />)
    })

    const textarea = container.querySelector('textarea[name="message"]') as HTMLTextAreaElement
    act(() => {
      setTextareaValue(textarea, 'Keyboard shortcut cheatsheet')
    })

    const form = container.querySelector('form') as HTMLFormElement
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
    })

    expect(container.textContent).toContain('Continue on GitHub')

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
