import { Link } from 'react-router'
import { buttonClass } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'

export function ExpenseNotFound({ roomId }: { roomId: number }) {
  return (
    <Panel className="max-w-[560px] px-[23px] py-6" role="status">
      <h1 className="text-[19px] leading-[29px] font-bold text-ink">This expense doesn&apos;t exist or isn&apos;t in this room.</h1>
      <p className="mt-2 text-sm text-muted">It may have been removed, or the link may be wrong.</p>
      <Link to={`/rooms/${roomId}/expenses`} className={buttonClass('secondary', 'mt-5 w-[143px] text-xs')}>
        Back to expenses
      </Link>
    </Panel>
  )
}

/** Shown when the caller's share cannot take a payment (pending, settled, payer, void, or changed under them). */
export function CannotPay({ roomId, expenseId }: { roomId: number; expenseId: number }) {
  return (
    <Panel className="max-w-[560px] px-[23px] py-6" role="status">
      <h1 className="text-[19px] leading-[29px] font-bold text-ink">This share can&apos;t be paid right now.</h1>
      <p className="mt-2 text-sm text-muted">It may already be awaiting verification or settled.</p>
      <Link to={`/rooms/${roomId}/expenses/${expenseId}`} className={buttonClass('secondary', 'mt-5 w-[136px] text-[13px]')}>
        Back to expense
      </Link>
    </Panel>
  )
}

export function PageSkeleton() {
  return <div role="status" aria-label="Loading payment" className="h-[694px] w-[880px] max-w-full animate-pulse rounded-panel bg-gray" />
}
