import { afterEach, describe, expect, it } from 'vitest'
import {
  getStreamFailureMessage,
  getStreamStatusSnapshot,
  resetStreamStatusStore,
  resolveStationStreamStatus,
  setActiveStreamState,
  subscribeStreamStatus,
} from '@/features/player/stream-status-store'

describe('streamStatusStore', () => {
  afterEach(() => {
    resetStreamStatusStore()
  })

  it('tracks the active station status', () => {
    setActiveStreamState('st-1', 'buffering')
    expect(resolveStationStreamStatus(getStreamStatusSnapshot(), 'st-1', true)).toBe('buffering')

    setActiveStreamState('st-1', 'offline', 'timeout')
    expect(resolveStationStreamStatus(getStreamStatusSnapshot(), 'st-1', true)).toBe('offline')
    expect(getStreamStatusSnapshot().activeFailureReason).toBe('timeout')

    setActiveStreamState('st-2', 'online')
    expect(resolveStationStreamStatus(getStreamStatusSnapshot(), 'st-2', true)).toBe('online')
    expect(resolveStationStreamStatus(getStreamStatusSnapshot(), 'st-1', true)).toBe('idle')
    expect(resolveStationStreamStatus(getStreamStatusSnapshot(), 'st-1', true, true)).toBe(
      'offline',
    )
  })

  it('clears the failure reason when the active station comes back online', () => {
    setActiveStreamState('st-1', 'offline', 'error')
    setActiveStreamState('st-1', 'online')
    expect(getStreamStatusSnapshot().activeFailureReason).toBeNull()
    expect(resolveStationStreamStatus(getStreamStatusSnapshot(), 'st-1', true)).toBe('online')
  })

  it('always resolves stations without a streamUrl as offline', () => {
    expect(resolveStationStreamStatus(getStreamStatusSnapshot(), 'st-no-url', false)).toBe(
      'offline',
    )
  })

  it('notifies subscribers only when state actually changes', () => {
    let calls = 0
    const unsubscribe = subscribeStreamStatus(() => {
      calls += 1
    })

    setActiveStreamState('st-1', 'buffering')
    setActiveStreamState('st-1', 'buffering')
    expect(calls).toBe(1)

    setActiveStreamState('st-1', 'online')
    expect(calls).toBe(2)

    unsubscribe()
    setActiveStreamState('st-1', 'idle')
    expect(calls).toBe(2)
  })

  it('maps failure reasons to user-facing messages', () => {
    expect(getStreamFailureMessage('timeout')).toBe('Connection timed out')
    expect(getStreamFailureMessage('mixed_content')).toBe('Blocked (HTTP stream)')
    expect(getStreamFailureMessage('unsupported')).toBe('Format unsupported')
    expect(getStreamFailureMessage('ended')).toBe('Stream ended')
    expect(getStreamFailureMessage('error')).toBe('Stream unavailable')
    expect(getStreamFailureMessage(null)).toBe('Stream unavailable')
  })
})
