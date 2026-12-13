import { Link } from 'react-router'
import type { RepairRefVO } from '../../api/types'

/** "Linked repair R-… · title", linking to the ticket. Used by the expense form banner and the detail page. */
export function LinkedRepair({ roomId, repair, className = '' }: { roomId: number; repair: Pick<RepairRefVO, 'id' | 'code' | 'title'>; className?: string }) {
  return (
    <p className={`text-[13px] leading-5 text-muted ${className}`}>
      Linked repair{' '}
      <Link to={`/rooms/${roomId}/repairs/${repair.id}`} className="font-bold text-green underline">
        {`${repair.code} · ${repair.title}`}
      </Link>
    </p>
  )
}
