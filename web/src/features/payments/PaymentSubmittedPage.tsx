import { Link, useParams } from 'react-router'
import { useExpense } from '../../api/hooks/useExpense'
import clockIcon from '../../assets/icons/state-clock-large.svg'
import { useAuth } from '../../auth/authContext'
import { StateCard } from '../../components/states/StateCard'
import { Badge } from '../../components/ui/Badge'
import { buttonClass } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { Tooltip } from '../../components/ui/Tooltip'
import { formatMoney } from '../../lib/money'
import { isNotFound, parseId } from '../../lib/ids'
import { ReceiptLink } from '../attachments/ReceiptLink'
import { LinkedRepair } from '../expenses/LinkedRepair'
import { ExpenseNotFound } from './paymentShared'

/** Confirmation after recording a payment (Figma 16:1414). */
export function PaymentSubmittedPage() {
  const params = useParams()
  const roomId = Number(params.roomId)
  const id = parseId(params.id)
  const idOk = !Number.isNaN(id)
  const { me } = useAuth()
  const { data: expense, error, isError, refetch } = useExpense(roomId, id, { enabled: idOk })

  if (!idOk) return <ExpenseNotFound roomId={roomId} />
  if (isError && !expense) return isNotFound(error) ? <ExpenseNotFound roomId={roomId} /> : <StateCard preset="loadFailed" onAction={() => void refetch()} />
  if (!expense || !me) return <div role="status" aria-label="Loading payment" className="h-[530px] animate-pulse rounded-panel bg-gray" />

  const list = `/rooms/${roomId}/expenses`
  const payment = expense.shares.find((s) => s.userId === me.id)?.activePayment

  if (!payment) {
    return (
      <Panel className="max-w-[560px] px-[23px] py-6" role="status">
        <h1 className="text-[19px] leading-[29px] font-bold text-ink">No payment record found for your share yet.</h1>
        <p className="mt-2 text-sm text-muted">If you have paid, record it from the expense.</p>
        <Link to={`${list}/${id}`} className={buttonClass('secondary', 'mt-5 w-40')}>
          View this expense
        </Link>
      </Panel>
    )
  }

  return (
    <div>
      <header className="relative mb-[69px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">Payment record submitted</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">{`Waiting for ${payment.payeeName} to verify receipt. This share is not yet settled.`}</p>
      </header>
      <Panel className="mx-auto flex h-[530px] w-[816px] max-w-full flex-col items-center px-[56px]">
        <img src={clockIcon} alt="" width={64} height={64} className="mt-[47px]" />
        <h2 className="mt-[41px] text-[30px] leading-[45px] font-bold text-ink">{`${formatMoney(payment.amount)} · Awaiting receipt confirmation`}</h2>
        <p className="mt-[18px] text-base leading-6 text-muted">{`Once ${payment.payeeName} verifies receipt, the updated status will be shared with your room.`}</p>
        {expense.repair && <LinkedRepair roomId={roomId} repair={expense.repair} className="mt-3" />}
        <Badge tone="amber" className="mt-[43px] w-[180px]">
          Awaiting verification
        </Badge>
        {payment.attachmentId != null && <ReceiptLink roomId={roomId} attachmentId={payment.attachmentId} className="mt-4 text-sm leading-[21px]" />}
        <Link to={list} className={buttonClass('primary', 'mt-[55px] w-[320px]')}>
          Back to expenses
        </Link>
        <Tooltip content="Coming in phase 3">
          <span role="link" aria-disabled="true" tabIndex={0} className="mt-[31px] cursor-not-allowed text-sm leading-[21px] font-medium text-green focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green">
            View notifications
          </span>
        </Tooltip>
      </Panel>
    </div>
  )
}
