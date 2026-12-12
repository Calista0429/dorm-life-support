import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { RoomVO } from '../types'

export function useRoom(roomId: number) {
  return useQuery({
    queryKey: keys.room(roomId),
    queryFn: () => apiFetch<RoomVO>(`/api/rooms/${roomId}`),
    enabled: Number.isFinite(roomId),
  })
}
