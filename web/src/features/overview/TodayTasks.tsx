import { Link } from 'react-router'
import type { ToConfirmItem, ToVerifyItem } from '../../api/types'
import taskBill from '../../assets/icons/task-bill.svg'
import { formatMoney } from '../../lib/money'

type Task = { key: string; to: string; title: string; sub: string }

const MAX_TASKS = 4

/** My open to-dos: shares to confirm and payments to verify (Figma 16:465). Repairs arrive in phase 2. */
export function TodayTasks({ roomId, toConfirm, toVerify }: { roomId: number; toConfirm: ToConfirmItem[]; toVerify: ToVerifyItem[] }) {
  const expense = (id: number) => `/rooms/${roomId}/expenses/${id}`
  const tasks: Task[] = [
    ...toConfirm.map((t) => ({
      key: `c${t.expenseId}`,
      to: expense(t.expenseId),
      title: `${t.title} share pending`,
      sub: `Your share ${formatMoney(t.myShare)}`,
    })),
    ...toVerify.map((t) => ({
      key: `v${t.paymentId}`,
      to: expense(t.expenseId),
      title: `Verify ${t.fromName}'s payment`,
      sub: `${t.title} · ${formatMoney(t.amount)}`,
    })),
  ]
  const shown = tasks.slice(0, MAX_TASKS)
  const more = tasks.length - shown.length

  return (
    <section aria-labelledby="tasks-title" className="min-h-[208px] rounded-panel border border-line bg-paper px-[21px] pt-[19px] pb-5">
      <h2 id="tasks-title" className="text-lg leading-[27px] font-bold text-ink">
        Start with today's tasks
      </h2>
      <div className="mt-2.5 border-t border-line" />
      {tasks.length === 0 ? (
        <p className="mt-[17px] text-[15px] leading-[23px] font-medium text-muted">You're all caught up.</p>
      ) : (
        <ul className="mt-[17px] flex flex-col gap-[17px]">
          {shown.map((t) => (
            <li key={t.key}>
              <Link
                to={t.to}
                className="flex gap-[13px] rounded-input focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
              >
                <img src={taskBill} alt="" width={21} height={21} className="mt-1 shrink-0 self-start" />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] leading-[23px] font-medium text-ink">{t.title}</span>
                  <span className="block truncate text-sm leading-[21px] font-medium text-green">{t.sub}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {more > 0 && (
        <Link
          to={`/rooms/${roomId}/expenses`}
          className="mt-3 inline-block text-sm leading-[21px] font-medium text-green hover:underline"
        >
          {`and ${more} more`}
        </Link>
      )}
    </section>
  )
}
