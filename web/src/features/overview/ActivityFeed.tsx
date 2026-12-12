import type { ActivityItem } from '../../api/types'
import { activityStamp } from '../../lib/dates'
import { eventText } from '../../lib/eventText'
import { cx } from '../../components/ui/cx'

// Needs-attention events are amber, resolved ones green (Figma 16:512).
const dot = (type: string) =>
  type === 'CONFIRMED' || type === 'PAYMENT_VERIFIED' ? 'bg-green' : type === 'VOIDED' ? 'bg-muted' : 'bg-amber'

/** Newest-first room events; the list scrolls inside the card so ten events never stretch the page (Figma 16:512). */
export function ActivityFeed({ activity, timeZone, now }: { activity: ActivityItem[]; timeZone: string; now: Date }) {
  return (
    <section aria-labelledby="activity-title" className="min-h-[468px] rounded-panel border border-line bg-paper px-[21px] pt-[21px] pb-5">
      <h2 id="activity-title" className="text-[19px] leading-[29px] font-bold text-ink">
        Roommate activity
      </h2>
      {activity.length === 0 ? (
        <p className="mt-[34px] text-sm leading-[21px] text-muted">No activity yet.</p>
      ) : (
        <ul
          aria-label="Roommate activity"
          // focusable so keyboard users can scroll the list
          tabIndex={0}
          className="mt-[34px] max-h-[336px] overflow-y-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
        >
          {activity.map((a, i) => {
            const { title, detail } = eventText(a)
            return (
              <li key={`${a.expenseId}-${a.createdAt}-${i}`} className="relative h-[112px] pl-7">
                <span aria-hidden className={cx('absolute top-2.5 left-1.5 size-2 rounded-full', dot(a.type))} />
                {i < activity.length - 1 && <span aria-hidden className="absolute top-[25px] left-[9px] h-[85px] w-px bg-line" />}
                <p className="text-[11px] leading-[17px] text-muted">{activityStamp(a.createdAt, timeZone, now)}</p>
                <p className="mt-1.5 text-sm leading-[21px] font-medium text-ink">{title}</p>
                <p className="mt-[7px] text-xs leading-[18px] text-muted">{detail}</p>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
