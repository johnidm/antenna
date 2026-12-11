export type StreamStatus = 'idle' | 'buffering' | 'online' | 'offline'

export type StreamFailureReason = 'error' | 'timeout' | 'ended' | 'mixed_content' | 'unsupported'

export type StreamStatusSnapshot = {
  activeStationId: string | null
  activeStatus: StreamStatus
  activeFailureReason: StreamFailureReason | null
  offlineStationIds: ReadonlySet<string>
}

const INITIAL_SNAPSHOT: StreamStatusSnapshot = Object.freeze({
  activeStationId: null,
  activeStatus: 'idle',
  activeFailureReason: null,
  offlineStationIds: new Set<string>(),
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
  const currentOffline = snapshot.offlineStationIds
  let nextOffline = currentOffline

  if (stationId) {
    if (status === 'offline' && !currentOffline.has(stationId)) {
      const updated = new Set(currentOffline)
      updated.add(stationId)
      nextOffline = updated
    } else if (status === 'online' && currentOffline.has(stationId)) {
      const updated = new Set(currentOffline)
      updated.delete(stationId)
      nextOffline = updated
    }
  }

  if (
    snapshot.activeStationId === stationId &&
    snapshot.activeStatus === status &&
    snapshot.activeFailureReason === normalizedReason &&
    nextOffline === currentOffline
  ) {
    return
  }

  snapshot = {
    activeStationId: stationId,
    activeStatus: status,
    activeFailureReason: normalizedReason,
    offlineStationIds: nextOffline,
  }
  emit()
}

export function isStationMarkedOffline(stationId: string): boolean {
  return snapshot.offlineStationIds.has(stationId)
}

export function resolveStationStreamStatus(
  current: StreamStatusSnapshot,
  stationId: string,
  hasStreamUrl: boolean,
): StreamStatus {
  if (!hasStreamUrl) return 'offline'
  if (current.activeStationId === stationId) return current.activeStatus
  if (current.offlineStationIds.has(stationId)) return 'offline'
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
