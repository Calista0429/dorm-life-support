import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { PageResult, PurchaseCardVO } from '../types'

export function usePurchases(roomId: number, page: number, pageSize: number) {
  return useQuery({
    queryKey: [...keys.purchases(roomId, page), pageSize] as const,
    queryFn: () => apiFetch<PageResult<PurchaseCardVO>>(`/api/rooms/${roomId}/purchases?page=${page}&pageSize=${pageSize}`),
    enabled: Number.isFinite(roomId),
    placeholderData: keepPreviousData,
  })
}
