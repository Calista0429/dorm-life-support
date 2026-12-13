import type { ExpenseDetailVO, PaymentMethod, ShareVO } from '../../api/types'
import { Button } from '../../components/ui/Button'
import { StatusBadge } from '../../components/ui/Badge'
import { cx } from '../../components/ui/cx'
import { ReceiptLink } from '../attachments/ReceiptLink'
import { monthDayTime } from '../../lib/dates'
import { memberLabel } from '../../lib/memberLabel'
import { formatMoney } from '../../lib/money'

const methodLabels: Record<PaymentMethod, string> = {
  WECHAT: 'WeChat transfer (external)',
  ALIPAY: 'Alipay (external)',
  CASH: 'Cash',
  OTHER: 'Other',
}

const cols = 'grid grid-cols-[236px_160px_164px_minmax(0,1fr)] pl-5'
const head = 'text-xs leading-[18px] font-medium text-muted'

/** Member shares (Figma 16:993). Verify/Reject appear only on rows whose payment id the server listed. */
export function ShareTable({
  roomId,
  expense,
  meId,
  activeIds,
  timeZone,
  verifyingId,
  onVerify,
  onReject,
}: {
  roomId: number
  expense: ExpenseDetailVO
  meId: number
  /** The room's current active member ids; undefined until the room loads. */
  activeIds?: number[]
  timeZone: string
  verifyingId: number | null
  onVerify: (share: ShareVO) => void
  onReject: (share: ShareVO) => void
}) {
  return (
    <div role="table" aria-label="Member shares" className="mx-[7px]">
      <div role="row" className={cx(cols, 'h-[46px] items-center rounded-input bg-table')}>
        <span role="columnheader" className={head}>Member</span>
        <span role="columnheader" className={head}>Share due</span>
        <span role="columnheader" className={head}>Share confirmation</span>
        <span role="columnheader" className={head}>Payment</span>
      </div>
      {expense.shares.map((s) => {
        const p = s.activePayment
        const verifiable = p !== null && expense.permissions.verifiablePaymentIds.includes(p.id)
        const label = [memberLabel({ id: s.userId, name: s.name }, activeIds, meId), s.isPayer ? 'Paid upfront' : null].filter(Boolean).join(' · ')
        return (
          <div key={s.shareId} role="row" className="relative min-h-[65px] pb-4 after:absolute after:inset-x-4 after:bottom-0 after:h-px after:bg-line">
            <div className={cols}>
              <p role="cell" className="min-w-0 pt-6 pr-4 text-sm leading-[21px] font-medium text-ink">{label}</p>
              <p role="cell" className="pt-6 text-sm leading-[21px] text-ink">{formatMoney(s.amount)}</p>
              <div role="cell" className="pt-[22px]"><StatusBadge kind="confirm" value={s.confirmStatus} /></div>
              <div role="cell" className="pt-[22px]">
                <StatusBadge kind="payment" value={s.paymentStatus} />
                {p && !s.isPayer && (
                  <p className="mt-1.5 text-[11px] leading-[17px] text-muted">
                    {methodLabels[p.method]}
                    <br />
                    {monthDayTime(p.paidAt, timeZone)}
                    {p.attachmentId != null && (
                      <>
                        <br />
                        <ReceiptLink roomId={roomId} attachmentId={p.attachmentId} label={`View ${s.name}'s payment receipt`} />
                      </>
                    )}
                  </p>
                )}
              </div>
            </div>
            {verifiable && p && (
              <div className="mt-3 flex gap-2 pl-[416px]">
                <Button className="h-9 px-3 text-xs" disabled={verifyingId === p.id} loading={verifyingId === p.id} aria-label={`Verify received from ${s.name}, ${formatMoney(p.amount)}`} onClick={() => onVerify(s)}>
                  Verify received
                </Button>
                <Button variant="secondary" className="h-9 px-3 text-xs text-red" disabled={verifyingId === p.id} aria-label={`Reject payment from ${s.name}`} onClick={() => onReject(s)}>
                  Reject
                </Button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
