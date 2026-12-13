import { useQuery } from '@tanstack/react-query'
import { apiFetch, ApiError } from '../client'
import { keys } from '../keys'
import type { RepairDetailVO } from '../types'

export function useRepair(roomId: number, id: number, { enabled = true } = {}) {
  return useQuery({
    queryKey: keys.repair(roomId, id),
    queryFn: () => apiFetch<RepairDetailVO>(`/api/rooms/${roomId}/repairs/${id}`),
    enabled: enabled && Number.isFinite(roomId) && Number.isFinite(id),
    // A missing ticket will not appear by retrying.
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  })
}
