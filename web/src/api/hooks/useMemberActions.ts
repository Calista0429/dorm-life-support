import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { MeVO, RoomVO, TemporaryPasswordVO } from '../types'

/** Member management mutations. Each refreshes the room and `me` (roles and room list may have changed). */
export function useMemberActions(roomId: number) {
  const qc = useQueryClient()
  const base = `/api/rooms/${roomId}`
  const refresh = async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: keys.room(roomId) }), qc.invalidateQueries({ queryKey: keys.me })])
  }

  /** Resolves with the refreshed `me`, so the caller can decide where to go next. */
  const leave = useMutation({
    mutationFn: async () => {
      await apiFetch<null>(`${base}/leave`, { method: 'POST' })
      return qc.fetchQuery({ queryKey: keys.me, queryFn: () => apiFetch<MeVO>('/api/me'), staleTime: 0 })
    },
  })
  const remove = useMutation({
    mutationFn: (userId: number) => apiFetch<RoomVO>(`${base}/members/${userId}/remove`, { method: 'POST' }),
    onSuccess: refresh,
  })
  const makeAdmin = useMutation({
    mutationFn: (userId: number) => apiFetch<RoomVO>(`${base}/members/${userId}/make-admin`, { method: 'POST' }),
    onSuccess: refresh,
  })
  // The temporary password goes to `onPassword` and never into the mutation result, which TanStack keeps cached.
  const resetPassword = useMutation({
    mutationFn: async ({ userId, onPassword }: { userId: number; onPassword: (password: string) => void }) => {
      const res = await apiFetch<TemporaryPasswordVO>(`${base}/members/${userId}/reset-password`, { method: 'POST' })
      onPassword(res.temporaryPassword)
    },
  })
  return { leave, remove, makeAdmin, resetPassword }
}
