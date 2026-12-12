import { useSyncExternalStore } from 'react'

export type SyncStatus = { ok: boolean; lastSuccessAt?: Date }

let state: SyncStatus = { ok: true }
const listeners = new Set<() => void>()

function set(next: SyncStatus) {
  state = next
  listeners.forEach((l) => l())
}

export const syncStatus = {
  success: () => set({ ok: true, lastSuccessAt: new Date() }),
  failure: () => set({ ...state, ok: false }),
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(syncStatus.subscribe, syncStatus.get)
}
