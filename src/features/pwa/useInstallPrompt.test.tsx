// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type BeforeInstallPromptEvent, useInstallPrompt } from '@/features/pwa/useInstallPrompt'

function createBeforeInstallPromptEvent(
  outcome: 'accepted' | 'dismissed' = 'accepted',
): BeforeInstallPromptEvent & { prompt: ReturnType<typeof vi.fn> } {
  const event = new Event('beforeinstallprompt', {
    cancelable: true,
  }) as BeforeInstallPromptEvent & {
    prompt: ReturnType<typeof vi.fn>
  }
  event.prompt = vi.fn().mockResolvedValue(undefined)
  event.userChoice = Promise.resolve({ outcome, platform: 'web' })
  return event
}

function Harness({ onState }: { onState: (api: ReturnType<typeof useInstallPrompt>) => void }) {
  onState(useInstallPrompt())
  return null
}

describe('useInstallPrompt', () => {
  let container: HTMLDivElement
  let root: Root
  const originalMatchMedia = window.matchMedia

  beforeEach(() => {
    ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
    window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as typeof window.matchMedia
    container = document.createElement('div')
    document.body.appendChild(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
    window.matchMedia = originalMatchMedia
    vi.restoreAllMocks()
  })

  it('captures beforeinstallprompt and triggers the native prompt on demand', async () => {
    let state: ReturnType<typeof useInstallPrompt> | undefined

    act(() => {
      root.render(
        <Harness
          onState={(api) => {
            state = api
          }}
        />,
      )
    })

    expect(state?.canInstall).toBe(false)

    const promptEvent = createBeforeInstallPromptEvent('accepted')
    act(() => {
      window.dispatchEvent(promptEvent)
    })

    expect(promptEvent.defaultPrevented).toBe(true)
    expect(state?.canInstall).toBe(true)

    await act(async () => {
      await state?.promptInstall()
    })

    expect(promptEvent.prompt).toHaveBeenCalledTimes(1)
    expect(state?.canInstall).toBe(false)
  })

  it('hides install availability when appinstalled fires', () => {
    let state: ReturnType<typeof useInstallPrompt> | undefined

    act(() => {
      root.render(
        <Harness
          onState={(api) => {
            state = api
          }}
        />,
      )
    })

    act(() => {
      window.dispatchEvent(createBeforeInstallPromptEvent())
    })
    expect(state?.canInstall).toBe(true)

    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(state?.canInstall).toBe(false)
  })

  it('does not enable install when already running in standalone mode', () => {
    window.matchMedia = vi.fn().mockReturnValue({ matches: true }) as typeof window.matchMedia
    let state: ReturnType<typeof useInstallPrompt> | undefined

    act(() => {
      root.render(
        <Harness
          onState={(api) => {
            state = api
          }}
        />,
      )
    })

    const promptEvent = createBeforeInstallPromptEvent()
    act(() => {
      window.dispatchEvent(promptEvent)
    })

    expect(promptEvent.defaultPrevented).toBe(false)
    expect(state?.canInstall).toBe(false)
  })
})
