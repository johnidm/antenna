export type StreamStatus = 'idle' | 'buffering' | 'reconnecting' | 'online' | 'offline'

export type StreamFailureReason = 'error' | 'timeout' | 'ended' | 'mixed_content' | 'unsupported'

export type StreamStatusSnapshot = {
  activeStationId: string | null
  activeStatus: StreamStatus
  activeFailureReason: StreamFailureReason | null
}

const INITIAL_SNAPSHOT: StreamStatusSnapshot = Object.freeze({
  activeStationId: null,
  activeStatus: 'idle',
  activeFailureReason: null,
})

let snapshot: StreamStatusSnapshot = INITIAL_SNAPSHOT
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) {
    listener()
  }
}

export function subscribeStreamStatus(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getStreamStatusSnapshot(): StreamStatusSnapshot {
  return snapshot
}

export function getStreamStatusServerSnapshot(): StreamStatusSnapshot {
  return INITIAL_SNAPSHOT
}

export function setActiveStreamState(
  stationId: string | null,
  status: StreamStatus,
  failureReason: StreamFailureReason | null = null,
): void {
  const normalizedReason = status === 'offline' ? failureReason : null

  if (
    snapshot.activeStationId === stationId &&
    snapshot.activeStatus === status &&
    snapshot.activeFailureReason === normalizedReason
  ) {
    return
  }

  snapshot = {
    activeStationId: stationId,
    activeStatus: status,
    activeFailureReason: normalizedReason,
  }
  emit()
}

export function resolveStationStreamStatus(
  current: StreamStatusSnapshot,
  stationId: string,
  hasStreamUrl: boolean,
  rememberedOffline = false,
): StreamStatus {
  if (!hasStreamUrl) return 'offline'
  if (current.activeStationId === stationId) return current.activeStatus
  if (rememberedOffline) return 'offline'
  return 'idle'
}

/** True when an HTTPS page cannot load this stream because its URL is plain HTTP. */
export function isMixedContentStream(streamUrl: string | null): boolean {
  return (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    /^http:\/\//i.test(streamUrl ?? '')
  )
}

export function getStreamFailureMessage(reason: StreamFailureReason | null): string {
  switch (reason) {
    case 'timeout':
      return 'Connection timed out'
    case 'mixed_content':
      return 'Blocked (HTTP stream)'
    case 'unsupported':
      return 'Format unsupported'
    case 'ended':
      return 'Stream ended'
    default:
      return 'Stream unavailable'
  }
}

export function resetStreamStatusStore(): void {
  if (snapshot === INITIAL_SNAPSHOT) return
  snapshot = INITIAL_SNAPSHOT
  emit()
}
