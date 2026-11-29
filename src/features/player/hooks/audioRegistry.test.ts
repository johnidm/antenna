import { afterEach, describe, expect, it, vi } from 'vitest'
import { claim, release } from '@/features/player/hooks/audioRegistry'

function createFakeAudio(paused = false) {
  const el = {
    paused,
    pause: vi.fn(function (this: { paused: boolean }) {
      this.paused = true
    }),
  }
  return el as unknown as HTMLAudioElement & { pause: ReturnType<typeof vi.fn> }
}

describe('audioRegistry', () => {
  const tracked: HTMLAudioElement[] = []

  const register = (paused = false) => {
    const el = createFakeAudio(paused)
    tracked.push(el)
    return el
  }

  afterEach(() => {
    for (const el of tracked) {
      release(el)
    }
    tracked.length = 0
  })

  it('pauses the previously active playing element when another element claims playback', () => {
    const first = register(false)
    const second = register(false)

    claim(first)
    claim(second)

    expect(first.pause).toHaveBeenCalledTimes(1)
    expect(second.pause).not.toHaveBeenCalled()
  })

  it('does not pause the previous element if it is already paused', () => {
    const first = register(true)
    const second = register(false)

    claim(first)
    claim(second)

    expect(first.pause).not.toHaveBeenCalled()
  })

  it('does not pause when the same element claims again', () => {
    const first = register(false)

    claim(first)
    claim(first)

    expect(first.pause).not.toHaveBeenCalled()
  })

  it('clears the active element on release so subsequent claims do not pause it', () => {
    const first = register(false)
    const second = register(false)

    claim(first)
    release(first)
    claim(second)

    expect(first.pause).not.toHaveBeenCalled()
  })

  it('ignores release calls for non-active elements', () => {
    const first = register(false)
    const unrelated = register(false)
    const second = register(false)

    claim(first)
    release(unrelated)
    claim(second)

    expect(first.pause).toHaveBeenCalledTimes(1)
  })
})
