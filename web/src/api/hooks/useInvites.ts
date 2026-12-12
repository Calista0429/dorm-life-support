import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { InviteVO } from '../types'

/** The room's live invite code (ADMIN only); `null` when none exists. Never polled: the code must not change under the admin. */
export function useCurrentInvite(roomId: number, enabled: boolean) {
  return useQuery({
    queryKey: keys.invite(roomId),
    queryFn: ({ signal }) => apiFetch<InviteVO | null>(`/api/rooms/${roomId}/invites/current`, { signal }),
    enabled: enabled && Number.isFinite(roomId),
    refetchInterval: false,
    refetchOnWindowFocus: false,
    staleTime: 0,
    gcTime: 0,
  })
}

/** Creates a new code, revoking the previous one, and makes it the cached current code. */
export function useGenerateInvite(roomId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => apiFetch<InviteVO>(`/api/rooms/${roomId}/invites`, { method: 'POST' }),
    onSuccess: (invite) => queryClient.setQueryData(keys.invite(roomId), invite),
  })
}
