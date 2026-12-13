import { useSyncExternalStore } from 'react'
import { ApiError } from '../api/client'
import { time } from './dates'

export type SyncStatus = { ok: boolean; lastSuccessAt?: Date }

/** True only for failures that mean we cannot reach the server: network errors and 5xx. 4xx are normal app states. */
export function isConnectionError(error: unknown): boolean {
  return error instanceof ApiError && (error.errorCode === 'NETWORK' || error.status >= 500)
}

let state: SyncStatus = { ok: true }
const listeners = new Set<() => void>()

function set(next: SyncStatus) {
  state = next
  listeners.forEach((l) => l())
}

export const syncStatus = {
  success: () => set({ ok: true, lastSuccessAt: new Date() }),
  /** Marks the connection lost, but only when `error` actually indicates one. */
  failure: (error: unknown) => {
    if (isConnectionError(error)) set({ ...state, ok: false })
  },
  get: () => state,
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(syncStatus.subscribe, syncStatus.get)
}

/** "Connection lost · Last updated 10:32", shared by the top bar and page banners. */
export function connectionLostLabel(lastSuccessAt: Date | undefined, timeZone: string): string {
  return lastSuccessAt ? `Connection lost · Last updated ${time(lastSuccessAt.toISOString(), timeZone)}` : 'Connection lost'
}
