import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../client'
import type { AttachmentLinkVO } from '../types'

const REFRESH_BEFORE_MS = 60_000
const MIN_REFRESH_MS = 1_000

/**
 * The viewer's presigned link. It has its own cache key (never shared with the detail thumbnail), is dropped as
 * soon as the page unmounts, and is refetched a minute before `expiresAt`, so the URL on screen never expires.
 */
export function useReceiptLink(roomId: number, id: number, enabled: boolean) {
  return useQuery({
    queryKey: ['room', roomId, 'receipt-view', id] as const,
    queryFn: ({ signal }) => apiFetch<AttachmentLinkVO>(`/api/rooms/${roomId}/attachments/${id}`, { signal }),
    enabled,
    staleTime: 0,
    gcTime: 0,
    refetchInterval: (query) => {
      const expiresAt = query.state.data?.expiresAt
      return expiresAt ? Math.max(MIN_REFRESH_MS, Date.parse(expiresAt) - Date.now() - REFRESH_BEFORE_MS) : false
    },
    refetchIntervalInBackground: true,
  })
}
