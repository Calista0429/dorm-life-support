import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { BlockerVO } from '../types'

/** What keeps a member from leaving; always fresh, and fetched only while a dialog needs it. */
export function useMemberBlockers(roomId: number, userId: number, enabled: boolean) {
  return useQuery({
    queryKey: keys.blockers(roomId, userId),
    queryFn: () => apiFetch<BlockerVO[]>(`/api/rooms/${roomId}/members/${userId}/blockers`),
    enabled,
    staleTime: 0,
    gcTime: 0,
  })
}
