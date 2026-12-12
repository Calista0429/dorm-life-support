import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { OverviewVO } from '../types'

export function useOverview(roomId: number) {
  return useQuery({
    queryKey: keys.overview(roomId),
    queryFn: () => apiFetch<OverviewVO>(`/api/rooms/${roomId}/overview`),
    enabled: Number.isFinite(roomId),
  })
}
