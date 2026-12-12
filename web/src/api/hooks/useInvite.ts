import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { InvitePreviewVO } from '../types'

export const INVITE_CODE_PATTERN = /^[A-Z0-9]{6}$/

/** Public room preview for an invite code. Only queries once `code` has the 6-character shape; the server decides validity. */
export function useInvite(code: string) {
  return useQuery({
    queryKey: keys.invitePreview(code),
    queryFn: ({ signal }) => apiFetch<InvitePreviewVO>(`/api/invites/${code}`, { signal }),
    enabled: INVITE_CODE_PATTERN.test(code),
    refetchInterval: false,
    staleTime: 30_000,
  })
}
