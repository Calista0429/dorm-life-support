import { useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { useExpense } from '../../api/hooks/useExpense'
import { useRecordPayment } from '../../api/hooks/useRecordPayment'
import { keys } from '../../api/keys'
import type { AttachmentVO, PaymentMethod } from '../../api/types'
import infoIcon from '../../assets/icons/state-info.svg'
import { useAuth } from '../../auth/authContext'
import { StateCard } from '../../components/states/StateCard'
import { Button, buttonClass } from '../../components/ui/Button'
import { Checkbox } from '../../components/ui/Checkbox'
import { Input } from '../../components/ui/Input'
import { MaskIcon } from '../../components/ui/MaskIcon'
import { Panel } from '../../components/ui/Panel'
import { Select } from '../../components/ui/Select'
import { formatMoney } from '../../lib/money'
import { AttachmentUpload } from '../attachments/AttachmentUpload'
import { LinkedRepair } from '../expenses/LinkedRepair'
import { isNotFound, parseId } from '../../lib/ids'
import { CannotPay, ExpenseNotFound, PageSkeleton } from './paymentShared'

const METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'WECHAT', label: 'WeChat transfer (external)' },
  { value: 'ALIPAY', label: 'Alipay (external)' },
  { value: 'CASH', label: 'Cash' },
  { value: 'OTHER', label: 'Other' },
]

const pad = (n: number) => String(n).padStart(2, '0')
/** A Date as the `YYYY-MM-DDTHH:mm` wall-clock text a datetime-local input uses (browser time zone). */
const toInputValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`

function Label({ htmlFor, children }: { htmlFor: string; children: string }) {
  return (
    <label htmlFor={htmlFor} className="mb-2 block text-[13px] leading-5 font-medium text-muted">
      {children}
    </label>
  )
}

/** Record that I paid my share outside the app (Figma 16:1312). Tongshe never moves money. */
export function PaymentFormPage() {
  const params = useParams()
  const roomId = Number(params.roomId)
  const id = parseId(params.id)
  const idOk = !Number.isNaN(id)
  const { me } = useAuth()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const ids = useId()
  const { data: expense, error, isError, refetch } = useExpense(roomId, id, { enabled: idOk, live: false })
  const pay = useRecordPayment(roomId, id, me?.id ?? 0)

  const [paidAt, setPaidAt] = useState(() => toInputValue(new Date()))
  const [method, setMethod] = useState<PaymentMethod>('WECHAT')
  const [proof, setProof] = useState<AttachmentVO | null>(null)
  const [uploading, setUploading] = useState(false)
  const [ack, setAck] = useState(false)
  const [timeError, setTimeError] = useState<string>()
  const [stale, setStale] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const [submitError, setSubmitError] = useState<string>()

  if (!idOk) return <ExpenseNotFound roomId={roomId} />
  if (isError && !expense) {
    return isNotFound(error) ? <ExpenseNotFound roomId={roomId} /> : <StateCard preset="loadFailed" onAction={() => void refetch()} />
  }
  if (!expense || !me) return <PageSkeleton />

  const mine = expense.shares.find((s) => s.userId === me.id)
  if (blocked || !expense.permissions.canPay || !mine) return <CannotPay roomId={roomId} expenseId={id} />

  const back = `/rooms/${roomId}/expenses/${id}`
  const payee = expense.payer.name

  const submit = () => {
    const when = Date.parse(paidAt)
    if (Number.isNaN(when)) return setTimeError('Choose when you paid.')
    if (when > Date.now()) return setTimeError("Payment time can't be in the future.")
    setTimeError(undefined)
    setSubmitError(undefined)
    pay.mutate(
      { version: expense.version, paidAt: new Date(when).toISOString(), method, ...(proof ? { attachmentId: proof.id } : {}), acknowledged: true },
      {
        onSuccess: () => navigate(`/rooms/${roomId}/expenses/${id}/paid`),
        onError: (e) => {
          if (e instanceof ApiError && e.errorCode === 'VERSION_CONFLICT') return setStale(true)
          if (e instanceof ApiError && e.errorCode === 'INVALID_STATE') {
            void qc.invalidateQueries({ queryKey: keys.room(roomId) })
            return setBlocked(true)
          }
          setSubmitError(e instanceof ApiError ? e.message : 'Something went wrong. Please try again')
        },
      },
    )
  }

  const viewLatest = async () => {
    const result = await refetch()
    if (!result.isError) setStale(false)
  }

  return (
    <div>
      <header className="relative mb-[37px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">Record an external payment</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">The recipient must verify receipt before your share is marked as settled.</p>
        <Link to={back} className={buttonClass('secondary', 'absolute top-[7px] right-0 w-[136px] text-[13px]')}>
          Back to expense
        </Link>
      </header>

      <Panel className="mx-auto w-[880px] max-w-full px-[31px] pt-[25px] pb-[32px]">
        <h2 className="text-[17px] leading-[26px] font-bold text-ink">{`${expense.title} · My share`}</h2>
        {expense.repair && <LinkedRepair roomId={roomId} repair={expense.repair} className="mt-1" />}
        <p className="mt-[15px] text-[42px] leading-[63px] font-bold text-ink">{formatMoney(mine.amount)}</p>
        <div className="mt-[17px] flex h-[52px] items-center gap-3 rounded-input bg-sand px-3.5">
          <MaskIcon src={infoIcon} size={18} className="text-amber" />
          <p className="text-[13px] leading-5 text-amber">{`Pay ${payee} externally first, then record it here. Tongshe does not transfer funds.`}</p>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-[26px]">
          <div>
            <Label htmlFor={`${ids}-payee`}>Recipient</Label>
            <Input id={`${ids}-payee`} readOnly value={`${payee} · Paid upfront`} />
          </div>
          <div>
            <Label htmlFor={`${ids}-amount`}>Amount paid (CNY)</Label>
            <Input id={`${ids}-amount`} readOnly value={mine.amount} />
          </div>
          <div>
            <Label htmlFor={`${ids}-time`}>Payment time</Label>
            <Input
              id={`${ids}-time`}
              type="datetime-local"
              value={paidAt}
              invalid={Boolean(timeError)}
              aria-describedby={timeError ? `${ids}-time-error` : undefined}
              onChange={(e) => {
                setPaidAt(e.target.value)
                setTimeError(undefined)
              }}
            />
            {timeError && (
              <p id={`${ids}-time-error`} role="alert" className="mt-2 text-xs text-red">
                {timeError}
              </p>
            )}
          </div>
          <div>
            <Label htmlFor={`${ids}-method`}>Payment method</Label>
            <Select id={`${ids}-method`} value={method} onValueChange={(v) => setMethod(v as PaymentMethod)} options={METHODS} />
          </div>
          <div className="col-span-2">
            <p className="mb-2 text-[13px] leading-5 font-medium text-muted">Payment receipt</p>
            <AttachmentUpload roomId={roomId} value={proof} onChange={setProof} onBusyChange={setUploading} />
          </div>
        </div>

        <div className="mt-8">
          <Checkbox checked={ack} onCheckedChange={setAck}>
            I have paid and checked the amount and recipient.
          </Checkbox>
        </div>

        {stale && (
          <div className="mt-6">
            <StateCard preset="expenseUpdated" onAction={() => void viewLatest()} />
          </div>
        )}
        {submitError && (
          <p role="alert" className="mt-4 text-[13px] leading-5 text-red">
            {submitError}
          </p>
        )}

        <Button className="mt-[42px] w-full" loading={pay.isPending} disabled={!ack || uploading || stale} onClick={submit}>
          Submit payment record
        </Button>
      </Panel>
    </div>
  )
}
