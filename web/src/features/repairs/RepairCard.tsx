import { Link } from 'react-router'
import type { RepairCardVO } from '../../api/types'
import toolIcon from '../../assets/icons/tool.svg'
import { Badge } from '../../components/ui/Badge'
import { MaskIcon } from '../../components/ui/MaskIcon'
import { activityStamp } from '../../lib/dates'
import { STATUS_LABEL } from '../../lib/repairLabels'
import { STATUS_TONE } from './statusTone'

function subline(r: RepairCardVO, tz: string): string {
  if (r.status === 'SUBMITTED') return `${activityStamp(r.createdAt, tz)} · Reported by ${r.reporterName}`
  if (r.status === 'REVIEW') return `${activityStamp(r.updatedAt, tz)} · Awaiting review`
  if (r.status === 'DONE' || r.status === 'CANCELLED') {
    const verb = r.status === 'DONE' ? 'Completed' : 'Withdrawn'
    return `${verb} ${activityStamp(r.closedAt ?? r.updatedAt, tz)}${r.hasLinkedCost ? ' · Expense linked' : ''}`
  }
  return `Updated ${activityStamp(r.updatedAt, tz)}${r.assigneeName ? ` · ${r.assigneeName}` : ''}`
}

/** One ticket on the board (Figma 16:1912). The whole card links to the ticket. */
export function RepairCard({ roomId, repair, roomNo, timezone }: { roomId: number; repair: RepairCardVO; roomNo: string; timezone: string }) {
  return (
    <Link
      to={`/rooms/${roomId}/repairs/${repair.id}`}
      className="block rounded-panel border border-line bg-paper px-[17px] pt-[17px] pb-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
    >
      <div className="flex items-center justify-between">
        <MaskIcon src={toolIcon} size={20} className="text-green" />
        <Badge tone={STATUS_TONE[repair.status]}>{STATUS_LABEL[repair.status]}</Badge>
      </div>
      <h3 className="mt-4 text-[17px] leading-[26px] font-bold text-ink">{repair.title}</h3>
      <p className="mt-1 text-xs leading-[18px] text-muted">{subline(repair, timezone)}</p>
      <div className="mt-[17px] flex items-center justify-between border-t border-line pt-2 text-[11px] leading-[17px] text-muted">
        <span>{`Room ${roomNo} · All members can view`}</span>
        <span aria-hidden className="text-green">→</span>
      </div>
    </Link>
  )
}
