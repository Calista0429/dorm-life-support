import { Link } from 'react-router'
import type { MemberVO, SummaryVO } from '../../api/types'
import { Avatar } from '../../components/ui/Avatar'
import { formatMoney } from '../../lib/money'
import { monthLabel } from '../../lib/dates'

const MAX_AVATARS = 5

/** This month's shared ledger: total, my share, and what is settled vs still to pay (Figma 16:449). */
export function LedgerCard({
  roomId,
  roomNo,
  summary,
  members,
}: {
  roomId: number
  roomNo: string
  summary: SummaryVO
  members: MemberVO[]
}) {
  const monthName = monthLabel(summary.month).replace(/ \d{4}$/, '')
  const shown = members.length > MAX_AVATARS ? members.slice(0, MAX_AVATARS - 1) : members
  const extra = members.length - shown.length
  return (
    <section
      aria-labelledby="ledger-title"
      className="relative min-h-[208px] rounded-panel border border-line bg-mint px-[23px] pt-[21px] pb-5"
    >
      <h2 id="ledger-title" className="text-base leading-6 font-bold text-green">
        {`Room ${roomNo} · ${monthName} expenses`}
      </h2>
      <p className="mt-[15px] -mb-px text-[40px] leading-[60px] font-bold text-nav">{formatMoney(summary.totalAmount)}</p>
      <p className="whitespace-pre text-sm leading-[21px] text-green">
        {`${summary.expenseCount} shared ${summary.expenseCount === 1 ? 'expense' : 'expenses'}   /   My share ${formatMoney(summary.myShare)}`}
      </p>
      <Link
        to={`/rooms/${roomId}/expenses?month=${summary.month}`}
        className="mt-6 inline-block text-sm leading-[21px] font-medium text-green hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
      >
        View this month's expenses
      </Link>

      <div role="group" aria-label="Room members" className="absolute top-[27px] left-[495px] flex gap-2">
        {shown.map((m, i) => (
          <Avatar key={m.userId} name={m.name} tone={i === 3 ? 'ledgerWarm' : 'ledger'} className="size-[34px]" />
        ))}
        {extra > 0 && (
          <span className="inline-flex size-[34px] items-center justify-center rounded-full bg-ledger-avatar text-sm font-bold text-green">
            +{extra}
          </span>
        )}
      </div>
      <div className="absolute top-[105px] left-[495px] h-[70px] w-[220px] rounded-[10px] bg-ledger-box px-4 pt-3 text-green">
        <p className="text-sm leading-[21px] font-bold">{`Settled ${formatMoney(summary.mySettled)}`}</p>
        <p className="mt-1.5 text-xs leading-[18px]">{`To pay ${formatMoney(summary.myToPay)}`}</p>
      </div>
    </section>
  )
}
