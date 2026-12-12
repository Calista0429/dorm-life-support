import { Link, useParams } from 'react-router'
import { useExpense } from '../../api/hooks/useExpense'
import checkIcon from '../../assets/icons/check-large.svg'
import infoIcon from '../../assets/icons/state-info.svg'
import { StateCard } from '../../components/states/StateCard'
import { buttonClass } from '../../components/ui/Button'
import { MaskIcon } from '../../components/ui/MaskIcon'
import { Panel } from '../../components/ui/Panel'
import { formatMoney } from '../../lib/money'

/** Figma writes these without the space ("¥33.34"), unlike the headline amount. */
const compact = (amount: string) => formatMoney(amount).replace('¥ ', '¥')

/** Confirmation after creating an expense (Figma 16:834). */
export function ExpenseCreatedPage() {
  const params = useParams()
  const roomId = Number(params.roomId)
  const id = Number(params.id)
  const { data: expense, isError, refetch } = useExpense(roomId, id)

  if (isError && !expense) return <StateCard preset="loadFailed" onAction={() => void refetch()} />
  if (!expense) return <div role="status" aria-label="Loading expense" className="h-[614px] animate-pulse rounded-panel bg-gray" />

  const list = `/rooms/${roomId}/expenses`
  return (
    <div>
      <header className="relative mb-[51px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">Confirmation requested</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">Expense recorded. Each participant will receive one notification.</p>
        <Link to={list} className={buttonClass('secondary', 'absolute top-[7px] right-0 w-[143px] text-xs')}>
          Back to expenses
        </Link>
      </header>
      <Panel className="mx-auto h-[614px] w-[880px] max-w-full">
        <div className="flex flex-col items-center px-[79px] pt-[43px]">
          <span className="flex size-[88px] items-center justify-center rounded-full bg-mint">
            <img src={checkIcon} alt="" width={40} height={40} />
          </span>
          <p className="mt-2 text-xs leading-[18px] text-muted">{expense.code}</p>
          <h2 className="mt-1 text-[28px] leading-[42px] font-bold text-ink">{expense.title}</h2>
          <p className="text-[40px] leading-[60px] font-bold text-ink">{formatMoney(expense.totalAmount)}</p>
          <p className="mt-1.5 flex flex-wrap justify-center gap-x-8 text-base leading-6 text-muted">
            {expense.shares.map((s) => (
              <span key={s.shareId}>{`${s.name} ${compact(s.amount)}`}</span>
            ))}
          </p>
          <div className="mt-[41px] flex h-12 w-full items-center gap-3 rounded-input bg-mint px-3.5">
            <MaskIcon src={infoIcon} size={18} className="shrink-0 text-green" />
            <p className="text-[13px] leading-5 text-green">{`Allocated total ${compact(expense.totalAmount)} matches the expense.`}</p>
          </div>
          <p className="mt-8 text-[13px] leading-5 text-muted">Participants notified. Once everyone confirms, record and verify payments.</p>
          <Link to={list} className={buttonClass('primary', 'mt-[50px] w-[320px]')}>
            View expenses
          </Link>
          <div className="mt-[15px] flex gap-6 text-[13px]">
            <Link to={`${list}/${expense.id}`} className="font-bold text-green hover:underline">
              View this expense
            </Link>
            <Link to={`${list}/new`} className="font-bold text-green hover:underline">
              Add another expense
            </Link>
          </div>
        </div>
      </Panel>
    </div>
  )
}
