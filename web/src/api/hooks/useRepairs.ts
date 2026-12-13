import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { PageResult, RepairBoardVO, RepairCardVO, RepairCreateDTO, RepairDetailVO } from '../types'

export function useRepairBoard(roomId: number) {
  return useQuery({
    queryKey: keys.repairs(roomId),
    queryFn: () => apiFetch<RepairBoardVO>(`/api/rooms/${roomId}/repairs`),
    enabled: Number.isFinite(roomId),
  })
}

export function useClosedRepairs(roomId: number, page: number, pageSize: number) {
  return useQuery({
    queryKey: [...keys.repairsClosed(roomId, page), pageSize] as const,
    queryFn: () => apiFetch<PageResult<RepairCardVO>>(`/api/rooms/${roomId}/repairs/closed?page=${page}&pageSize=${pageSize}`),
    enabled: Number.isFinite(roomId),
    placeholderData: keepPreviousData,
  })
}

/** Creates a ticket; the caller owns the Idempotency-Key so a retry after an ambiguous failure reuses it. */
export function useCreateRepair(roomId: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ dto, key }: { dto: RepairCreateDTO; key: string }) =>
      apiFetch<RepairDetailVO>(`/api/rooms/${roomId}/repairs`, { method: 'POST', body: dto, idempotencyKey: key }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.room(roomId) }),
  })
}
