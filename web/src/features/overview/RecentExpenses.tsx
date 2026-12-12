import { Link } from 'react-router'
import type { ExpenseListItemVO } from '../../api/types'
import { shortDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { RowStatusBadge } from '../expenses/RowStatusBadge'

const cols = 'grid grid-cols-[261px_214px_1fr] gap-x-6 px-5'

function shareLine(e: ExpenseListItemVO): string {
  if (e.myShare === null) return '—'
  const label = e.myPaymentStatus === 'SETTLED' ? 'Settled' : e.myPaymentStatus === 'ADVANCED' ? 'Paid upfront' : 'My share'
  return `${label} ${formatMoney(e.myShare)}`
}

/** Latest five expenses with my share and status (Figma 16:476). */
export function RecentExpenses({ roomId, expenses }: { roomId: number; expenses: ExpenseListItemVO[] }) {
  return (
    <section
      aria-labelledby="recent-title"
      className="min-h-[468px] rounded-panel border border-line bg-paper px-[7px] pt-[21px] pb-5"
    >
      <div className="flex items-start justify-between px-4 pr-[60px]">
        <h2 id="recent-title" className="text-[19px] leading-[29px] font-bold text-ink">
          Every expense, accounted for
        </h2>
        <Link
          to={`/rooms/${roomId}/expenses`}
          className="mt-[5px] text-sm leading-[21px] font-medium text-green hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
        >
          All expenses
        </Link>
      </div>
      <div aria-hidden className={`${cols} mt-[28px] h-[46px] items-center rounded-input bg-table text-xs leading-[18px] font-medium text-muted`}>
        <span>Expense</span>
        <span>Total / my share</span>
        <span>Status</span>
      </div>
      <ul aria-label="Recent expenses">
        {expenses.map((e) => (
          <li
            key={e.id}
            className={`${cols} relative h-[76px] pt-3.5 after:absolute after:inset-x-4 after:bottom-0 after:h-px after:bg-line`}
          >
            <div className="min-w-0">
              <Link
                to={`/rooms/${roomId}/expenses/${e.id}`}
                className="block truncate text-sm leading-[21px] font-medium text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
              >
                {e.title}
              </Link>
              <p className="truncate text-xs leading-[18px] text-muted">{`Paid by ${e.payerName} · ${shortDate(e.occurredOn)}`}</p>
            </div>
            <div>
              <p className="text-sm leading-[21px] font-medium text-ink">{formatMoney(e.totalAmount)}</p>
              <p className="text-xs leading-[18px] text-muted">{shareLine(e)}</p>
            </div>
            <div className="mt-2 self-start">
              <RowStatusBadge expense={e} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
