import type { RepairStatus } from '../../api/types'
import type { BadgeTone } from '../../components/ui/Badge'

export const STATUS_TONE: Record<RepairStatus, BadgeTone> = {
  SUBMITTED: 'gray',
  ACCEPTED: 'amber',
  IN_PROGRESS: 'amber',
  REVIEW: 'blue',
  DONE: 'green',
  CANCELLED: 'gray',
}
