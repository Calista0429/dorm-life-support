import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { apiFetch, ApiError } from '../client'
import { newUuid } from '../../lib/uuid'
import { keys } from '../keys'
import type { ExpenseDetailVO } from '../types'

/**
 * Confirm / dispute / void / verify / reject. Every success renders the returned detail at once and then
 * invalidates the whole room prefix so lists, overview and summary catch up.
 */
export function useExpenseActions(roomId: number, expenseId: number) {
  const qc = useQueryClient()
  const url = `/api/rooms/${roomId}`
  const sync = (detail: ExpenseDetailVO) => {
    qc.setQueryData(keys.expense(roomId, detail.id), detail)
    void qc.invalidateQueries({ queryKey: keys.room(roomId) })
  }
  const post = (path: string, body?: unknown, idempotencyKey?: string) =>
    apiFetch<ExpenseDetailVO>(`${url}${path}`, { method: 'POST', body, idempotencyKey })

  // One Idempotency-Key per payment for the life of the page. It survives an ambiguous failure (network, 5xx,
  // non-JSON) so a retry cannot verify twice, and is replaced after a definitive 4xx.
  const verifyKeys = useRef(new Map<number, string>())

  const confirm = useMutation({ mutationFn: (version: number) => post(`/expenses/${expenseId}/confirm`, { version }), onSuccess: sync })
  const dispute = useMutation({
    mutationFn: (v: { version: number; reason: string }) => post(`/expenses/${expenseId}/dispute`, v),
    onSuccess: sync,
  })
  const voidIt = useMutation({ mutationFn: (reason: string) => post(`/expenses/${expenseId}/void`, { reason }), onSuccess: sync })
  const reject = useMutation({
    mutationFn: (v: { paymentId: number; reason: string }) => post(`/payments/${v.paymentId}/reject`, { reason: v.reason }),
    onSuccess: sync,
  })
  const verify = useMutation({
    mutationFn: (paymentId: number) => {
      const key = verifyKeys.current.get(paymentId) ?? newUuid()
      verifyKeys.current.set(paymentId, key)
      return post(`/payments/${paymentId}/verify`, undefined, key)
    },
    onSuccess: (detail, paymentId) => {
      verifyKeys.current.delete(paymentId)
      sync(detail)
    },
    onError: (err, paymentId) => {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.errorCode !== 'NETWORK') {
        verifyKeys.current.delete(paymentId)
      }
    },
  })
  return { confirm, dispute, voidIt, reject, verify }
}
