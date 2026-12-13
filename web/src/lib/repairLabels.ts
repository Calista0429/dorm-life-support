import type { RepairStatus, RepairUpdateVO } from '../api/types'

// Wording follows Figma 16:1958 (stepper) and 16:1823 (board): the last step is "Completed", not "Done".
export const STATUS_LABEL: Record<RepairStatus, string> = {
  SUBMITTED: 'Submitted',
  ACCEPTED: 'Accepted',
  IN_PROGRESS: 'In progress',
  REVIEW: 'Review due',
  DONE: 'Completed',
  CANCELLED: 'Withdrawn',
}

export const BOARD_COLUMNS: { title: string; statuses: RepairStatus[] }[] = [
  { title: 'Submitted', statuses: ['SUBMITTED'] },
  { title: 'In progress', statuses: ['ACCEPTED', 'IN_PROGRESS'] },
  { title: 'Review due', statuses: ['REVIEW'] },
  { title: 'Completed', statuses: ['DONE'] },
]

/** One timeline entry: a bold title line and the note (if any) under it. */
export function updateLine(u: RepairUpdateVO): { title: string; detail: string | null } {
  const actor = u.actorName
  const detail = u.note
  const { fromStatus: from, toStatus: to } = u
  const title = (() => {
    if (to === 'SUBMITTED' && from === null) return `${actor} · Issue reported`
    if (to === 'ACCEPTED') return `Accepted · recorded by ${actor}`
    if (to === 'IN_PROGRESS' && from === 'ACCEPTED') return `Repair started · recorded by ${actor}`
    if (to === 'REVIEW' && from === 'IN_PROGRESS') return `Work completed · recorded by ${actor}`
    if (to === 'DONE') return `${actor} · Repair accepted`
    if (to === 'IN_PROGRESS' && from === 'REVIEW') return `${actor} · Reopened`
    if (to === 'CANCELLED') return `${actor} · Withdrawn`
    return `${actor} · Progress update`
  })()
  return { title, detail }
}
