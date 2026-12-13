import { useMutation, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../client'
import { keys } from '../keys'
import type { RepairAssigneeDTO, RepairDetailVO, RepairStatusDTO } from '../types'

/**
 * Status change, note, assignee and photo on one ticket. Every success renders the returned detail at once and
 * invalidates the room prefix so the board and overview catch up.
 */
export function useRepairActions(roomId: number, repairId: number) {
  const qc = useQueryClient()
  const url = `/api/rooms/${roomId}/repairs/${repairId}`
  const sync = (detail: RepairDetailVO) => {
    qc.setQueryData(keys.repair(roomId, repairId), detail)
    void qc.invalidateQueries({ queryKey: keys.room(roomId) })
  }
  const changeStatus = useMutation({
    mutationFn: (dto: RepairStatusDTO) => apiFetch<RepairDetailVO>(`${url}/status`, { method: 'POST', body: dto }),
    onSuccess: sync,
  })
  /** The caller owns the Idempotency-Key so a retry of the same note reuses it. */
  const addNote = useMutation({
    mutationFn: ({ note, key }: { note: string; key: string }) =>
      apiFetch<RepairDetailVO>(`${url}/notes`, { method: 'POST', body: { note }, idempotencyKey: key }),
    onSuccess: sync,
  })
  const saveAssignee = useMutation({
    mutationFn: (dto: RepairAssigneeDTO) => apiFetch<RepairDetailVO>(`${url}/assignee`, { method: 'PUT', body: dto }),
    onSuccess: sync,
  })
  const addPhoto = useMutation({
    mutationFn: (attachmentId: number) => apiFetch<RepairDetailVO>(`${url}/photos`, { method: 'POST', body: { attachmentId } }),
    onSuccess: sync,
  })
  return { changeStatus, addNote, saveAssignee, addPhoto }
}
