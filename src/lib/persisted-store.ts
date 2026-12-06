/**
 * Shared scaffolding for a `localStorage`-backed, `useSyncExternalStore`-compatible
 * module-level store: lazy hydration, cross-tab sync via the `storage` event, and
 * listener management. Used by favorites and history, which differ only in what
 * they store and how they shape their snapshot.
 */
export function createPersistedStore<TItem, TSnapshot>(config: {
  storageKey: string
  emptySnapshot: TSnapshot
  buildSnapshot: (items: TItem[]) => TSnapshot
  readFromStorage: () => TItem[]
  parseStored: (raw: string | null) => TItem[]
}) {
  const { storageKey, emptySnapshot, buildSnapshot, readFromStorage, parseStored } = config

  const listeners = new Set<() => void>()
  let hydrated = false
  let snapshot: TSnapshot = emptySnapshot
  let storageListenerAttached = false

  function notify(): void {
    for (const listener of listeners) {
      listener()
    }
  }

  function ensureHydrated(): void {
    if (hydrated || typeof window === 'undefined') return
    hydrated = true
    snapshot = buildSnapshot(readFromStorage())
  }

  function handleStorageEvent(event: StorageEvent): void {
    if (event.key !== null && event.key !== storageKey) return
    hydrated = true
    snapshot = event.key === null ? emptySnapshot : buildSnapshot(parseStored(event.newValue))
    notify()
  }

  function attachStorageListener(): void {
    if (storageListenerAttached || typeof window === 'undefined') return
    window.addEventListener('storage', handleStorageEvent)
    storageListenerAttached = true
  }

  function detachStorageListener(): void {
    if (!storageListenerAttached || typeof window === 'undefined') return
    window.removeEventListener('storage', handleStorageEvent)
    storageListenerAttached = false
  }

  function subscribe(listener: () => void): () => void {
    ensureHydrated()
    listeners.add(listener)
    attachStorageListener()

    return () => {
      listeners.delete(listener)
      if (listeners.size === 0) {
        detachStorageListener()
      }
    }
  }

  function getSnapshot(): TSnapshot {
    ensureHydrated()
    return snapshot
  }

  function getServerSnapshot(): TSnapshot {
    return emptySnapshot
  }

  function setItems(items: TItem[]): void {
    snapshot = buildSnapshot(items)
    notify()
  }

  function sync(): void {
    hydrated = typeof window !== 'undefined'
    snapshot = hydrated ? buildSnapshot(readFromStorage()) : emptySnapshot
    notify()
  }

  return { subscribe, getSnapshot, getServerSnapshot, setItems, sync }
}
