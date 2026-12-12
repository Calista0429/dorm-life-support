import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { AttachmentLinkVO } from '../types'

export const fetchAttachmentLink = (roomId: number, id: number) =>
  apiFetch<AttachmentLinkVO>(`/api/rooms/${roomId}/attachments/${id}`)

/** A presigned link lives 10 minutes, so it is treated as stale after 8 and refetched before it can expire. */
export const LINK_STALE_MS = 8 * 60_000

export function useAttachmentLink(roomId: number, id: number | undefined, enabled = true) {
  return useQuery({
    queryKey: keys.attachment(roomId, id ?? 0),
    queryFn: () => fetchAttachmentLink(roomId, id!),
    enabled: enabled && id !== undefined,
    staleTime: LINK_STALE_MS,
    refetchInterval: false,
  })
}
