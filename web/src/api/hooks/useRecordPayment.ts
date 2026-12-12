import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef } from 'react'
import { apiFetch, ApiError } from '../client'
import { newUuid } from '../../lib/uuid'
import { keys } from '../keys'
import type { ExpenseDetailVO, PaymentVO, RecordPaymentDTO } from '../types'

/**
 * Records an external payment for the caller's own share. One Idempotency-Key lives for the whole mount: it is
 * kept after an ambiguous failure (network, 5xx, non-JSON) so a retry cannot record twice, and replaced after a
 * definitive 4xx. On success the cached detail is patched at once and the room prefix is invalidated.
 */
export function useRecordPayment(roomId: number, expenseId: number, meId: number) {
  const qc = useQueryClient()
  const key = useRef(newUuid())
  return useMutation({
    mutationFn: (dto: RecordPaymentDTO) =>
      apiFetch<PaymentVO>(`/api/rooms/${roomId}/expenses/${expenseId}/payments`, { method: 'POST', body: dto, idempotencyKey: key.current }),
    onSuccess: (payment) => {
      key.current = newUuid()
      qc.setQueryData<ExpenseDetailVO>(keys.expense(roomId, expenseId), (d) =>
        d && {
          ...d,
          shares: d.shares.map((s) => (s.userId === meId ? { ...s, paymentStatus: 'PENDING_VERIFY', activePayment: payment } : s)),
          permissions: { ...d.permissions, canPay: false },
        },
      )
      void qc.invalidateQueries({ queryKey: keys.room(roomId) })
    },
    onError: (err) => {
      if (err instanceof ApiError && err.status >= 400 && err.status < 500 && err.errorCode !== 'NETWORK') key.current = newUuid()
    },
  })
}
