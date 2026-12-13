import { Link } from 'react-router'
import type { Category, ExpenseListItemVO } from '../../api/types'
import { Badge, StatusBadge, type BadgeTone } from '../../components/ui/Badge'
import { cx } from '../../components/ui/cx'
import { memberLabel } from '../../lib/memberLabel'
import { formatMoney } from '../../lib/money'
import { RowStatusBadge } from './RowStatusBadge'

const categories: Record<Category, [string, BadgeTone]> = {
  UTILITIES: ['Utilities', 'blue'],
  INTERNET: ['Internet', 'blue'],
  SUPPLIES: ['Supplies', 'green'],
  REPAIRS: ['Repairs', 'gray'],
  OTHER: ['Other', 'gray'],
}

const cols = 'grid grid-cols-[286px_112px_142px_142px_154px_142px_122px] pl-5'
const head = 'text-xs leading-[18px] font-medium text-muted'

function Row({ roomId, e, activeIds }: { roomId: number; e: ExpenseListItemVO; activeIds?: number[] }) {
  const [categoryLabel, categoryTone] = categories[e.category]
  const voided = e.status === 'VOID'
  const amount = cx('pt-6 text-sm leading-[21px]', voided ? 'text-muted' : 'text-ink')
  return (
    <div
      role="row"
      className={cx(cols, 'relative h-20 after:absolute after:inset-x-4 after:bottom-0 after:h-px after:bg-line')}
    >
      <div role="cell" className="min-w-0 pt-3.5 pr-4">
        <p className={cx('truncate text-sm leading-[21px] font-medium', voided ? 'text-muted' : 'text-ink')}>{e.title}</p>
        <p className="truncate text-xs leading-[18px] text-muted">{`${e.code} · ${memberLabel({ id: e.payerId, name: e.payerName }, activeIds)}`}</p>
      </div>
      <div role="cell" className="pt-[22px]">
        <Badge tone={categoryTone}>{categoryLabel}</Badge>
      </div>
      <div role="cell" className={amount}>
        {formatMoney(e.totalAmount)}
      </div>
      <div role="cell" className={amount}>
        {e.myShare === null ? '—' : formatMoney(e.myShare)}
      </div>
      <div role="cell" className="pt-[22px]">
        {/* Figma 16:631 keeps confirmation and payment apart ("All confirmed" + "Settled"), so only a void row uses the combined status. */}
        {voided ? <RowStatusBadge expense={e} /> : <StatusBadge kind="expense" confirmedCount={e.confirmedCount} participantCount={e.participantCount} />}
      </div>
      <div role="cell" className="pt-[22px]">
        {e.myPaymentStatus === null || voided ? (
          <span className="text-sm leading-[26px] text-muted">—</span>
        ) : (
          <StatusBadge kind="payment" value={e.myPaymentStatus} />
        )}
      </div>
      <div role="cell" className="pt-6">
        <Link
          to={`/rooms/${roomId}/expenses/${e.id}`}
          aria-label={`View ${e.title}`}
          className="text-sm leading-[21px] font-medium text-green hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
        >
          View
        </Link>
      </div>
    </div>
  )
}

/** The expense table (Figma 16:631). `empty` replaces the rows with a quiet line. */
export function LedgerTable({
  roomId,
  expenses,
  activeIds,
  empty,
}: {
  roomId: number
  expenses: ExpenseListItemVO[]
  /** The room's current active member ids; undefined until the room loads. */
  activeIds?: number[]
  empty: React.ReactNode
}) {
  return (
    <div role="table" aria-label="Expenses">
      <div role="rowgroup">
        <div role="row" className={cx(cols, 'h-[46px] items-center rounded-input bg-table')}>
          <span role="columnheader" className={head}>Expense / recorded by</span>
          <span role="columnheader" className={head}>Category</span>
          <span role="columnheader" className={head}>Total</span>
          <span role="columnheader" className={head}>My share</span>
          <span role="columnheader" className={head}>Confirmation</span>
          <span role="columnheader" className={head}>Payment</span>
          <span role="columnheader" className="sr-only">Actions</span>
        </div>
      </div>
      <div role="rowgroup">
        {expenses.length === 0 ? (
          <div role="row">
            <div role="cell" className="px-5 pt-10 text-sm leading-[21px] text-muted">
              {empty}
            </div>
          </div>
        ) : (
          expenses.map((e) => <Row key={e.id} roomId={roomId} e={e} activeIds={activeIds} />)
        )}
      </div>
    </div>
  )
}
