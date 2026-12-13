import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { useExpense } from '../../api/hooks/useExpense'
import { useExpenseActions } from '../../api/hooks/useExpenseActions'
import { useRoom } from '../../api/hooks/useRoom'
import { keys } from '../../api/keys'
import type { ExpenseDetailVO, ShareVO } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { StateCard } from '../../components/states/StateCard'
import { Badge, StatusBadge } from '../../components/ui/Badge'
import { Button, buttonClass } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { useToast } from '../../components/ui/Toast'
import { parseId, isNotFound } from '../../lib/ids'
import { shortDate } from '../../lib/dates'
import { memberLabel } from '../../lib/memberLabel'
import { formatMoney, fromCents, toCents } from '../../lib/money'
import { DisputeDialog } from './DisputeDialog'
import { EventTimeline } from './EventTimeline'
import { LinkedRepair } from './LinkedRepair'
import { PurchaseBreakdown } from './PurchaseBreakdown'
import { ReceiptCard } from './ReceiptCard'
import { RejectDialog } from './RejectDialog'
import { ShareTable } from './ShareTable'
import { VoidDialog } from './VoidDialog'

function NotFound({ roomId }: { roomId: number }) {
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

function Skeleton() {
  return <div role="status" aria-label="Loading expense" className="h-[702px] animate-pulse rounded-panel bg-gray" />
}

/** "Repaid to Zhou Yu: ¥ x of ¥ y": what the other members owe the payer and how much of it is settled. */
function repaidSummary(e: ExpenseDetailVO, activeIds?: number[]): string | null {
  let owed = 0n
  let settled = 0n
  for (const s of e.shares) {
    if (s.isPayer) continue
    owed += toCents(s.amount)
    if (s.paymentStatus === 'SETTLED') settled += toCents(s.amount)
  }
  return owed === 0n ? null : `Repaid to ${memberLabel(e.payer, activeIds)}: ${formatMoney(fromCents(settled))} of ${formatMoney(fromCents(owed))}`
}

/** Expense detail (Figma 16:916, confirmed treatment 16:1048). Every action is gated by `permissions`. */
export function ExpenseDetailPage() {
  const params = useParams()
  const roomId = Number(params.roomId)
  const id = parseId(params.id)
  const idOk = !Number.isNaN(id)
  const { me } = useAuth()
  const toast = useToast()
  const qc = useQueryClient()
  const room = useRoom(roomId)
  const { data: expense, error, isError, refetch } = useExpense(roomId, id, { enabled: idOk })
  const actions = useExpenseActions(roomId, id)

  const [stale, setStale] = useState(false)
  const [actionError, setActionError] = useState<string>()
  const [disputeOpen, setDisputeOpen] = useState(false)
  const [voidOpen, setVoidOpen] = useState(false)
  const [rejectTarget, setRejectTarget] = useState<ShareVO | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const busy = useRef(false) // synchronous guard: a double click lands before React re-renders

  if (!idOk) return <NotFound roomId={roomId} />
  if (isError && !expense) {
    if (isNotFound(error)) return <NotFound roomId={roomId} />
    return <StateCard preset="loadFailed" onAction={() => void refetch()} />
  }
  if (!expense || !me) return <Skeleton />

  const activeIds = room.data?.members.map((m) => m.userId)
  const timeZone = room.data?.timezone ?? 'Asia/Shanghai'
  const list = `/rooms/${roomId}/expenses`
  const mine = expense.shares.find((s) => s.userId === me.id)
  const perm = expense.permissions
  const voided = expense.status === 'VOID'

  /** Concurrent-change outcomes are handled here; anything else is thrown to the caller to show. */
  const guarded = async (run: () => Promise<unknown>) => {
    try {
      await run()
    } catch (e) {
      if (e instanceof ApiError && e.errorCode === 'VERSION_CONFLICT') return setStale(true)
      if (e instanceof ApiError && e.errorCode === 'INVALID_STATE') {
        toast({ title: 'Already handled. Showing the latest.' })
        void qc.invalidateQueries({ queryKey: keys.room(roomId) })
        return
      }
      throw e
    }
  }
  const inline = async (run: () => Promise<unknown>) => {
    if (busy.current) return
    busy.current = true
    setActionError(undefined)
    try {
      await guarded(run)
    } catch (e) {
      setActionError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again')
    } finally {
      busy.current = false
    }
  }

  const viewLatest = async () => {
    const result = await refetch()
    if (!result.isError) setStale(false)
  }

  const hint = perm.canConfirm
    ? 'Check the receipt and amount. Contact the recorder with any concerns.'
    : perm.canPay && mine?.confirmStatus === 'CONFIRMED'
      ? 'Share confirmed. Record your payment after transferring the money.'
      : null
  const hasFooter = voided || perm.canConfirm || perm.canDispute || perm.canPay || perm.canEdit || perm.canVoid

  return (
    <div>
      <header className="relative mb-[28px]">
        <h1 ref={heading} tabIndex={-1} className="text-[30px] leading-[45px] font-bold text-ink outline-none">
          {expense.title}
        </h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">
          {`Expense ${expense.code}`}
          {room.data ? `   ·   Room ${room.data.roomNo} members only` : ''}
        </p>
        <Link to={list} className={buttonClass('secondary', 'absolute top-[7px] right-0 w-[143px] text-xs')}>
          Back to expenses
        </Link>
      </header>

      {voided && (
        <div role="status" className="mb-6 rounded-input bg-rose px-4 py-3 text-[13px] leading-5 text-red">
          {`This expense was voided: ${expense.voidReason ?? 'no reason given'}. Settle any payments already made directly in WeChat.`}
        </div>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_376px] items-start gap-6">
        <Panel className="flex min-h-[702px] flex-col pb-6">
          <div className="relative px-[23px] pt-[21px]">
            <p className="text-sm leading-[21px] text-muted">Total expense</p>
            <p className="mt-[13px] text-[38px] leading-[57px] font-bold text-ink">{formatMoney(expense.totalAmount)}</p>
            <div className="absolute top-[29px] right-[23px]">
              {voided ? (
                <Badge tone="gray">Voided</Badge>
              ) : (
                <StatusBadge kind="expense" confirmedCount={expense.confirmedCount} participantCount={expense.participantCount} />
              )}
            </div>
            <p className="mt-[9px] text-sm leading-[21px] text-muted">
              {`Paid by ${memberLabel(expense.payer, activeIds)}    ·    ${shortDate(expense.occurredOn)}    ·    ${expense.splitMethod === 'EQUAL' ? 'Split equally among' : 'Custom split among'} ${expense.participantCount}`}
            </p>
            {expense.note && <p className="mt-1 text-[13px] leading-5 text-muted">{expense.note}</p>}
            {expense.repair && <LinkedRepair roomId={roomId} repair={expense.repair} className="mt-1" />}
          </div>
          {expense.items.length > 0 && <PurchaseBreakdown items={expense.items} total={expense.totalAmount} />}
          <div className="mx-[23px] mt-[25px] h-px bg-line" />
          <div className="flex items-baseline justify-between px-[23px] pt-[21px]">
            <h2 className="text-[19px] leading-[29px] font-bold text-ink">Member shares</h2>
            {repaidSummary(expense, activeIds) && <p className="text-xs text-muted">{repaidSummary(expense, activeIds)}</p>}
          </div>
          <p className="px-[23px] text-[13px] leading-5 text-muted">Confirmation approves your share. Payments are tracked separately.</p>
          <div className="mt-6">
            <ShareTable
              roomId={roomId}
              expense={expense}
              meId={me.id}
              activeIds={activeIds}
              timeZone={timeZone}
              verifyingId={actions.verify.isPending ? (actions.verify.variables ?? null) : null}
              onVerify={(s) => void inline(() => actions.verify.mutateAsync(s.activePayment!.id))}
              onReject={setRejectTarget}
            />
          </div>

          {actionError && (
            <p role="alert" className="mx-[23px] mt-4 text-[13px] leading-5 text-red">
              {actionError}
            </p>
          )}

          {stale && (
            <div className="mx-[23px] mt-6">
              <StateCard preset="expenseUpdated" onAction={() => void viewLatest()} />
            </div>
          )}

          {hasFooter && !stale && (
            <div className="mt-auto px-[23px] pt-6">
              {hint && <p className="mb-[14px] text-[13px] leading-5 text-muted">{hint}</p>}
              <div className="flex flex-wrap gap-4">
                {voided ? (
                  <Link to={`${list}/new?copyFrom=${expense.id}`} className={buttonClass('primary', 'w-[304px]')}>
                    Copy as new expense
                  </Link>
                ) : (
                  <>
                    {perm.canConfirm && mine && (
                      <Button
                        className="w-[304px]"
                        loading={actions.confirm.isPending}
                        onClick={() => void inline(() => actions.confirm.mutateAsync(expense.version))}
                      >
                        {`Confirm my ${formatMoney(mine.amount)} share`}
                      </Button>
                    )}
                    {perm.canPay && (
                      <Link to={`${list}/${expense.id}/pay`} className={buttonClass('primary', 'w-[304px]')}>
                        Record payment
                      </Link>
                    )}
                    {perm.canDispute && (
                      <Button variant="secondary" className="w-40" onClick={() => setDisputeOpen(true)}>
                        Raise a concern
                      </Button>
                    )}
                    {perm.canEdit && (
                      <Link to={`${list}/${expense.id}/edit`} className={buttonClass('secondary', 'w-40')}>
                        Edit
                      </Link>
                    )}
                    {perm.canVoid && (
                      <Button variant="secondary" className="w-40 text-red" onClick={() => setVoidOpen(true)}>
                        Void
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </Panel>

        <Panel className="min-h-[702px] px-[23px] pt-[21px] pb-6">
          <h2 className="text-[19px] leading-[29px] font-bold text-ink">Receipt</h2>
          <ReceiptCard roomId={roomId} attachment={expense.attachment} />
          <h2 className="mt-[34px] text-[19px] leading-[29px] font-bold text-ink">Activity log</h2>
          <EventTimeline events={expense.events} timeZone={timeZone} allConfirmed={expense.allConfirmed} />
        </Panel>
      </div>

      <DisputeDialog
        open={disputeOpen}
        onOpenChange={setDisputeOpen}
        fallbackFocus={heading}
        onSubmit={(reason) => guarded(() => actions.dispute.mutateAsync({ version: expense.version, reason }))}
      />
      <VoidDialog open={voidOpen} onOpenChange={setVoidOpen} fallbackFocus={heading} onSubmit={(reason) => guarded(() => actions.voidIt.mutateAsync(reason))} />
      <RejectDialog
        fallbackFocus={heading}
        name={rejectTarget?.name ?? 'The payer'}
        open={rejectTarget !== null}
        onOpenChange={(open) => !open && setRejectTarget(null)}
        onSubmit={(reason) => guarded(() => actions.reject.mutateAsync({ paymentId: rejectTarget!.activePayment!.id, reason }))}
      />
    </div>
  )
}
