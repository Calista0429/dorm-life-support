import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { ExpenseListItemVO, ExpenseListQuery, PageResult, SummaryVO } from '../types'

function toSearch(params: Record<string, string | number | boolean | undefined>): string {
  const search = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined) search.set(k, String(v))
  return search.toString()
}

export function useExpenses(roomId: number, query: ExpenseListQuery, enabled = true) {
  return useQuery({
    queryKey: keys.expenses(roomId, query),
    queryFn: () => apiFetch<PageResult<ExpenseListItemVO>>(`/api/rooms/${roomId}/expenses?${toSearch({ ...query })}`),
    enabled: enabled && Number.isFinite(roomId),
    placeholderData: keepPreviousData,
  })
}

export function useSummary(roomId: number, month: string | undefined) {
  return useQuery({
    queryKey: keys.summary(roomId, month),
    queryFn: () => apiFetch<SummaryVO>(`/api/rooms/${roomId}/expenses/summary?${toSearch({ month })}`),
    enabled: Number.isFinite(roomId) && month !== undefined,
    placeholderData: keepPreviousData,
  })
}
