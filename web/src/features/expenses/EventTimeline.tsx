import type { EventVO } from '../../api/types'
import { eventStamp } from '../../lib/dates'
import { eventText } from '../../lib/eventText'

// Reasons are the point of these events; the other details repeat what the headline already says.
const WITH_DETAIL = new Set(['DISPUTED', 'PAYMENT_REJECTED', 'VOIDED'])

/** Activity log (Figma 16:1035): newest first, as served. */
export function EventTimeline({ events, timeZone, allConfirmed }: { events: EventVO[]; timeZone: string; allConfirmed: boolean }) {
  return (
    <ol className="mt-[19px]">
      {events.map((e, i) => {
        const { title, detail } = eventText({ ...e, awaitingConfirm: !allConfirmed })
        return (
          <li key={e.id} className="relative pb-[34px] pl-[24px] last:pb-0">
            <span aria-hidden className="absolute top-[8px] left-[5px] size-1.5 rounded-full bg-green" />
            {i < events.length - 1 && <span aria-hidden className="absolute top-[19px] bottom-[-2px] left-[7px] w-px bg-line" />}
            <p className="text-[11px] leading-[17px] text-muted">{eventStamp(e.createdAt, timeZone)}</p>
            <p className="text-[13px] leading-5 text-ink">{title}</p>
            {WITH_DETAIL.has(e.type) && <p className="text-xs leading-[18px] text-muted">{detail}</p>}
          </li>
        )
      })}
    </ol>
  )
}
