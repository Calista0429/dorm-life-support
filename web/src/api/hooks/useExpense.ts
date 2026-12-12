import { useQuery } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { ExpenseDetailVO } from '../types'

/** One expense with its shares and permissions. `live: false` stops background refetches (used while a form is open). */
export function useExpense(roomId: number, id: number, { enabled = true, live = true } = {}) {
  return useQuery({
    queryKey: keys.expense(roomId, id),
    queryFn: ({ signal }) => apiFetch<ExpenseDetailVO>(`/api/rooms/${roomId}/expenses/${id}`, { signal }),
    enabled: enabled && Number.isFinite(roomId) && Number.isFinite(id),
    ...(live ? {} : { refetchInterval: false as const, refetchOnWindowFocus: false }),
  })
}
