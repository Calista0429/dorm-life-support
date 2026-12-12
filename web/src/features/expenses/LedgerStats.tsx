import type { ReactNode } from 'react'
import type { SummaryVO } from '../../api/types'
import clockIcon from '../../assets/icons/stat-clock.svg'
import billAmber from '../../assets/icons/stat-bill-amber.svg'
import billGreen from '../../assets/icons/stat-bill-green.svg'
import { Panel } from '../../components/ui/Panel'
import { monthLabel } from '../../lib/dates'
import { formatMoney } from '../../lib/money'

function Stat({ icon, label, value, note }: { icon: string; label: string; value: string; note: ReactNode }) {
  return (
    <Panel className="h-[128px] px-[18px] pt-[18px]">
      <div className="flex h-5 items-center gap-3">
        <img src={icon} alt="" width={20} height={20} />
        <h2 className="text-[13px] leading-5 text-muted">{label}</h2>
      </div>
      <p className="mt-[9px] text-[30px] leading-[45px] font-bold text-ink">{value}</p>
      <p className="mt-0.5 text-xs leading-[18px] text-muted">{note}</p>
    </Panel>
  )
}

/** Month spend, what awaits my confirmation, and what I still owe (Figma 16:598 / 16:604 / 16:610). */
export function LedgerStats({ summary, isCurrentMonth }: { summary: SummaryVO; isCurrentMonth: boolean }) {
  const n = summary.expenseCount
  const toConfirm = summary.outstandingToConfirmCount
  return (
    <div className="grid grid-cols-3 gap-6">
      <Stat
        icon={billGreen}
        label={isCurrentMonth ? 'Shared spending this month' : `Shared spending in ${monthLabel(summary.month)}`}
        value={formatMoney(summary.totalAmount)}
        note={`${n} ${n === 1 ? 'expense' : 'expenses'} · ${formatMoney(summary.perPerson)} per person`}
      />
      <Stat
        icon={clockIcon}
        label="To confirm"
        value={`${toConfirm} ${toConfirm === 1 ? 'item' : 'items'}`}
        note="Shares waiting for your confirmation"
      />
      <Stat
        icon={billAmber}
        label="My outstanding balance"
        value={formatMoney(summary.outstandingToPay)}
        note={
          Number(summary.outstandingPendingVerify) > 0
            ? `Awaiting verification ${formatMoney(summary.outstandingPendingVerify)}`
            : 'Confirm your share, then record payment'
        }
      />
    </div>
  )
}
