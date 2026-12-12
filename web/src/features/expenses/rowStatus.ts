import type { ExpenseListItemVO } from '../../api/types'
import type { BadgeTone } from '../../components/ui/Badge'

export type RowStatus = { label: string; tone: BadgeTone }

/** Status badge for an expense row, shared by the Overview "recent" list and the Expenses list (Figma 16:380, 16:528). */
export function rowStatus(
  e: Pick<ExpenseListItemVO, 'status' | 'paymentState' | 'allConfirmed' | 'confirmedCount' | 'participantCount'>,
): RowStatus {
  if (e.status === 'VOID') return { label: 'Voided', tone: 'gray' }
  if (e.paymentState === 'SETTLED') return { label: 'Settled', tone: 'green' }
  if (!e.allConfirmed) return { label: `${e.confirmedCount}/${e.participantCount} confirmed`, tone: 'amber' }
  if (e.paymentState === 'PARTIAL') return { label: 'Partly paid', tone: 'blue' }
  return { label: 'All confirmed', tone: 'green' }
}
