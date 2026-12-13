import type { RepairUpdateVO } from '../../api/types'
import { eventStamp } from '../../lib/dates'
import { updateLine } from '../../lib/repairLabels'

/** Progress updates (Figma 16:1958): newest first, as served. */
export function RepairTimeline({ updates, timeZone }: { updates: RepairUpdateVO[]; timeZone: string }) {
  return (
    <ol aria-label="Progress updates" className="mt-[19px]">
      {updates.map((u, i) => {
        const { title, detail } = updateLine(u)
        return (
          <li key={u.id} className="relative pb-[28px] pl-[26px] last:pb-0">
            <span aria-hidden className={`absolute top-[9px] left-[6px] size-2 rounded-full ${i === 0 ? 'bg-green' : 'bg-line'}`} />
            {i < updates.length - 1 && <span aria-hidden className="absolute top-[25px] bottom-[-3px] left-[9px] w-px bg-line" />}
            <p className="text-[11px] leading-[17px] text-muted">{eventStamp(u.createdAt, timeZone)}</p>
            <p className="text-sm leading-[21px] font-bold text-ink">{title}</p>
            {detail && <p className="text-[13px] leading-5 break-words text-muted">{detail}</p>}
          </li>
        )
      })}
    </ol>
  )
}
