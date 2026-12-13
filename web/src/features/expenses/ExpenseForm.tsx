import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError, apiFetch } from '../../api/client'
import { keys } from '../../api/keys'
import type { ExpenseCreateDTO, ExpenseDetailVO, ExpenseUpdateDTO, ExpenseUpsertDTO, MeVO, RepairRefVO, RoomVO } from '../../api/types'
import calendarIcon from '../../assets/icons/calendar.svg'
import infoIcon from '../../assets/icons/state-info.svg'
import { StateCard } from '../../components/states/StateCard'
import { Button, buttonClass } from '../../components/ui/Button'
import { Field } from '../../components/ui/Field'
import { Input } from '../../components/ui/Input'
import { MaskIcon } from '../../components/ui/MaskIcon'
import { Panel } from '../../components/ui/Panel'
import { Select } from '../../components/ui/Select'
import { todayIn } from '../../lib/dates'
import { clearDraft, loadDraft, saveDraft } from '../../lib/draft'
import { idemKey } from '../../lib/idemKey'
import { sumItems } from '../../lib/items'
import { normalizeAmountInput } from '../../lib/money'
import { newUuid } from '../../lib/uuid'
import { AttachmentUpload } from '../attachments/AttachmentUpload'
import {
  CATEGORIES,
  computeSplit,
  draftKeyFor,
  FIELD_IDS,
  FIELD_ORDER,
  LOCKED_MESSAGE,
  validateExpense,
  type ErrorField,
  type ExpenseErrors,
  type ExpenseFormValues,
} from './expenseSchema'
import { ItemsEditor } from './ItemsEditor'
import { LinkedRepair } from './LinkedRepair'
import { SplitPreview, type PreviewMember } from './SplitPreview'

type SubmitError =
  | { kind: 'network' }
  | { kind: 'server' }
  | { kind: 'conflict' }
  | { kind: 'reused' }
  | { kind: 'message'; text: string }

export interface ExpenseFormProps {
  roomId: number
  room: RoomVO
  me: MeVO
  mode: 'create' | 'edit'
  /** Draft and idempotency-key scope: `new`, `copy-<sourceId>` or the expense id. */
  scope: string
  /** The expense being edited; its version is pinned for the life of this form. */
  expense?: ExpenseDetailVO
  /** Loaded, copied or default values; a saved draft overrides them. */
  base: ExpenseFormValues
  /** amount, payer, split method and participants cannot change (R6). */
  lockAmounts: boolean
  /** Edit conflict: refetch the expense and remount this form with the latest values. */
  onViewLatest?: () => Promise<void>
  /** Create only: the repair ticket this cost is linked to; sent as `repairId`. */
  repair?: Pick<RepairRefVO, 'id' | 'code' | 'title'> | null
  /** Create only: the source repair was withdrawn, so this copy carries no link. */
  repairWithdrawn?: boolean
}

const errorBox = 'rounded-input bg-rose px-4 py-3 text-[13px] leading-5 text-red'

type Draft = Partial<ExpenseFormValues> & { baseVersion?: number }

const CREATE_RETRY_LINES: [string, string] = ["We couldn't confirm it was saved.", "Trying again is safe and won't create a duplicate."]

export function ExpenseForm({ roomId, room, me, mode, scope, expense: expenseProp, base, lockAmounts, onViewLatest, repair, repairWithdrawn }: ExpenseFormProps) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [expense] = useState(expenseProp) // pinned: a background refetch must not change the version we send
  const draftKey = draftKeyFor(me.id, roomId, scope)
  const idemId = `expense.${me.id}.${roomId}.${scope}`

  const activeIds = room.members.map((m) => m.userId)
  const members: PreviewMember[] = room.members.map((m) => ({ userId: m.userId, name: m.name, isMe: m.userId === me.id }))
  // Members who left but were loaded with the expense (R-15): listed with "(left)", allowed only while
  // nothing that asks for re-confirmation changes, and never re-addable once unchecked.
  const leavers: PreviewMember[] = []
  if (mode === 'edit' && expense) {
    for (const s of expense.shares) if (!activeIds.includes(s.userId)) leavers.push({ userId: s.userId, name: s.name, left: true })
    if (!activeIds.includes(expense.payer.id) && !leavers.some((l) => l.userId === expense.payer.id))
      leavers.push({ userId: expense.payer.id, name: expense.payer.name, left: true })
  }
  const previewMembers = [...members, ...leavers.filter((l) => expense?.shares.some((s) => s.userId === l.userId))]
  const leftNames = Object.fromEntries(leavers.map((l) => [l.userId, l.name]))

  const [draft] = useState(() => loadDraft<Draft>(draftKey))
  const [restored, setRestored] = useState(draft !== undefined)
  // An edit draft remembers the version its edits started from, so a newer server version still conflicts.
  const [version, setVersion] = useState(() => (typeof draft?.baseVersion === 'number' ? draft.baseVersion : expense?.version))
  const [values, setValues] = useState<ExpenseFormValues>(() => {
    if (!draft) return base
    const merged = { ...base, ...draft }
    if (lockAmounts) {
      // Locked fields always come from the server, whatever the draft says.
      return { ...merged, amount: base.amount, payerId: base.payerId, splitMethod: base.splitMethod, participantIds: base.participantIds, shares: base.shares }
    }
    const known = [...activeIds, ...leavers.map((l) => l.userId)]
    return {
      ...merged,
      participantIds: merged.participantIds.filter((id) => known.includes(id)),
      payerId: merged.payerId !== null && known.includes(merged.payerId) ? merged.payerId : activeIds.includes(me.id) ? me.id : null,
    }
  })
  const [touched, setTouched] = useState<Set<ErrorField>>(new Set())
  const [submitted, setSubmitted] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [submitError, setSubmitError] = useState<SubmitError | null>(null)

  // Create only. Persisted so a reload after an ambiguous failure retries with the same key; never part of the draft.
  const [initialKey] = useState(() => idemKey.get(idemId) ?? newUuid())
  const keyRef = useRef(initialKey)
  const inflight = useRef(false)
  const datePicker = useRef<HTMLInputElement>(null)

  const payerOptions = members.map((m) => ({ value: String(m.userId), label: m.isMe ? `${m.name} (me)` : m.name }))
  if (mode === 'edit' && expense && !activeIds.includes(expense.payer.id))
    payerOptions.push({ value: String(expense.payer.id), label: `${expense.payer.name} (left)` })

  const ctx = { today: todayIn(room.timezone), activeIds, leftNames, loaded: mode === 'edit' ? base : null, lockAmounts }
  const { errors } = validateExpense(values, ctx)
  const shown = (f: ErrorField) => (submitted || touched.has(f) ? errors[f] : undefined)
  const touch = (f: ErrorField) => setTouched((t) => new Set(t).add(f))
  const set = (patch: Partial<ExpenseFormValues>) => setValues((v) => ({ ...v, ...patch }))
  const hasItems = values.items.length > 0
  // With items (and amounts not locked) the total is their sum and is read-only.
  const itemsTotal = hasItems && !lockAmounts ? sumItems(values.items) : null
  const derived = hasItems && !lockAmounts
  const amount = derived ? itemsTotal : normalizeAmountInput(values.amount)

  const save = useMutation({
    mutationFn: (dto: ExpenseUpsertDTO) =>
      mode === 'edit' && expense
        ? apiFetch<ExpenseDetailVO>(`/api/rooms/${roomId}/expenses/${expense.id}`, {
            method: 'PUT',
            // PUT replaces items: a missing list would delete them. repairId is create-only and never sent here.
            body: { ...dto, items: dto.items ?? [], attachmentId: values.attachment?.id ?? null, version } satisfies Omit<ExpenseUpdateDTO, 'version'> & { version?: number },
          })
        : apiFetch<ExpenseDetailVO>(`/api/rooms/${roomId}/expenses`, {
            method: 'POST',
            body: {
              ...dto,
              ...(values.attachment ? { attachmentId: values.attachment.id } : {}),
              ...(repair ? { repairId: repair.id } : {}),
            } satisfies ExpenseCreateDTO,
            idempotencyKey: keyRef.current,
          }),
  })

  const failWith = (err: unknown) => {
    if (!(err instanceof ApiError)) return setSubmitError({ kind: 'message', text: 'Something went wrong. Please try again.' })
    // A definitive 4xx means the server rolled back: nothing saved, so the next attempt gets a fresh key.
    // A network error or 5xx may or may not have landed, so the same key is kept and a retry cannot double-create.
    // A non-JSON reply is reported as NETWORK whatever its status, so it is ambiguous too and keeps the key.
    if (err.status >= 400 && err.status < 500 && err.errorCode !== 'NETWORK') {
      keyRef.current = newUuid()
      idemKey.clear(idemId)
    }
    if (err.errorCode === 'NETWORK') return setSubmitError({ kind: 'network' })
    if (err.status >= 500) return setSubmitError({ kind: 'server' })
    if (err.errorCode === 'VERSION_CONFLICT') return setSubmitError({ kind: 'conflict' })
    if (err.errorCode === 'EXPENSE_LOCKED') return setSubmitError({ kind: 'message', text: LOCKED_MESSAGE })
    if (err.errorCode === 'IDEMPOTENCY_KEY_REUSED') return setSubmitError({ kind: 'reused' })
    if (err.status === 401) return setSubmitError({ kind: 'message', text: 'Your session expired. Sign in again; your input is kept as a draft.' })
    setSubmitError({ kind: 'message', text: err.message })
  }

  const focusFirstInvalid = (found: ExpenseErrors) => {
    const first = FIELD_ORDER.find((f) => found[f])
    if (!first) return
    const el =
      document.getElementById(FIELD_IDS[first]) ??
      (first === 'shares' ? document.querySelector<HTMLElement>('input[aria-label^="Share for"]') : null)
    el?.focus()
  }

  /** Opens the native date picker; browsers without showPicker get a focus/click fallback. */
  const openDatePicker = () => {
    const el = datePicker.current
    if (!el) return
    try {
      if (typeof el.showPicker === 'function') return el.showPicker()
    } catch {
      // showPicker can throw (e.g. not user-activated); fall through to the fallback
    }
    el.focus()
    el.click()
  }

  const submit = async () => {
    if (inflight.current || uploading) return
    const result = validateExpense(values, { ...ctx, today: todayIn(room.timezone) })
    setSubmitted(true)
    if (!result.dto) return focusFirstInvalid(result.errors)
    inflight.current = true
    setSubmitError(null)
    if (mode === 'create') idemKey.set(idemId, keyRef.current)
    saveDraft(draftKey, { ...values, ...(mode === 'edit' ? { baseVersion: version } : {}) }) // synchronously, before the request: a 401 redirect can never lose it
    try {
      const saved = await save.mutateAsync(result.dto)
      clearDraft(draftKey)
      idemKey.clear(idemId)
      void queryClient.invalidateQueries({ queryKey: keys.room(roomId) })
      void navigate(mode === 'edit' ? `/rooms/${roomId}/expenses/${saved.id}` : `/rooms/${roomId}/expenses/${saved.id}/created`)
    } catch (err) {
      failWith(err)
    } finally {
      inflight.current = false
    }
  }
  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submit()
  }

  const toggle = (userId: number, checked: boolean) => {
    const order = previewMembers.map((m) => m.userId)
    const ids = checked ? [...values.participantIds, userId] : values.participantIds.filter((id) => id !== userId)
    set({ participantIds: ids.sort((a, b) => order.indexOf(a) - order.indexOf(b)) })
  }

  const changeMethod = (method: ExpenseFormValues['splitMethod']) => {
    if (method === values.splitMethod) return
    if (method === 'CUSTOM' && amount !== null) {
      // Start from the equal split, keeping any share the user already typed.
      const equal = computeSplit(amount, 'EQUAL', values.participantIds, {}).shares
      const shares = { ...values.shares }
      for (const id of values.participantIds) if (normalizeAmountInput(shares[id] ?? '') === null && equal[id]) shares[id] = equal[id]
      return set({ splitMethod: method, shares })
    }
    set({ splitMethod: method })
  }

  const discardDraft = () => {
    clearDraft(draftKey)
    idemKey.clear(idemId)
    keyRef.current = newUuid()
    setVersion(expense?.version)
    setValues(base)
    setRestored(false)
    setTouched(new Set())
    setSubmitted(false)
    setSubmitError(null) // the old attempt's "trying again is safe" no longer describes the new key
  }

  const viewLatest = async () => {
    clearDraft(draftKey) // the draft holds the stale values; it must not override the latest ones
    await onViewLatest?.()
  }

  const participantsError = shown('participants') === 'Select at least one member.' ? undefined : shown('participants')

  return (
    <div>
      <header className="relative mb-[29px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">{mode === 'edit' ? 'Edit expense' : 'Add a shared expense'}</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">
          {mode === 'edit' ? 'Review your changes before saving.' : 'Check the total and members before requesting confirmation.'}
        </p>
        <Link to={`/rooms/${roomId}/expenses`} className={buttonClass('secondary', 'absolute top-[7px] right-0 w-[143px] text-xs')}>
          Back to expenses
        </Link>
      </header>

      {restored && (
        <div className="mb-6 flex items-center justify-between rounded-input bg-mint px-4 py-2" role="status">
          <p className="text-[13px] text-green">Restored your unsaved expense.</p>
          <Button variant="ghost" className="h-8! px-2 text-[13px]" onClick={discardDraft}>
            Discard
          </Button>
        </div>
      )}

      {submitError && (
        <div className="mb-6" role="alert">
          {submitError.kind === 'network' && (
            <StateCard preset="submitFailed" lines={mode === 'create' ? CREATE_RETRY_LINES : undefined} onAction={() => void submit()} />
          )}
          {submitError.kind === 'server' && (
            <StateCard
              preset="submitFailed"
              lines={mode === 'create' ? CREATE_RETRY_LINES : ['Something went wrong on our side.', 'Your input is kept; you can retry safely.']}
              onAction={() => void submit()}
            />
          )}
          {submitError.kind === 'conflict' && <StateCard preset="expenseUpdated" onAction={() => void viewLatest()} />}
          {submitError.kind === 'reused' && (
            <p className={errorBox}>
              This expense may already be saved. Check Expenses before trying again.{' '}
              <Link to={`/rooms/${roomId}/expenses`} className="font-bold underline">
                Go to Expenses
              </Link>
            </p>
          )}
          {submitError.kind === 'message' && <p className={errorBox}>{submitError.text}</p>}
        </div>
      )}

      {mode === 'create' && repairWithdrawn && (
        <p role="status" className="mb-6 rounded-input bg-mint px-4 py-3 text-[13px] leading-5 text-green">
          The linked repair was withdrawn, so this copy won&apos;t be linked.
        </p>
      )}
      {(mode === 'create' ? repair : expense?.repair) && (
        <LinkedRepair roomId={roomId} repair={(mode === 'create' ? repair : expense?.repair)!} className="mb-6" />
      )}

      <form noValidate onSubmit={onSubmit} className="grid grid-cols-[minmax(0,1fr)_408px] items-stretch gap-6">
        <Panel className="min-h-[704px] px-[23px] pt-[21px] pb-14">
          <h2 className="text-[19px] leading-[29px] font-bold text-ink">Expense details</h2>
          <div className="mt-[25px] flex flex-col gap-6">
            {mode === 'edit' && (
              <div className="flex items-start gap-3 rounded-input bg-mint px-3.5 py-3">
                <MaskIcon src={infoIcon} size={18} className="mt-0.5 shrink-0 text-green" />
                <div className="text-[13px] leading-5 text-green">
                  <p>Changing the amount, payer or participants asks everyone to confirm again.</p>
                  {lockAmounts && <p className="mt-1 font-medium">{LOCKED_MESSAGE}</p>}
                </div>
              </div>
            )}
            <Field label="Expense name *" id={FIELD_IDS.title} error={shown('title')}>
              {(c) => <Input {...c} value={values.title} onChange={(e) => set({ title: e.target.value })} onBlur={() => touch('title')} />}
            </Field>
            <div className="grid grid-cols-2 gap-6">
              <Field label="Total amount (CNY) *" id={FIELD_IDS.amount} error={shown('amount')}>
                {(c) => (
                  <Input
                    {...c}
                    inputMode="decimal"
                    autoComplete="off"
                    value={derived ? (itemsTotal ?? '') : values.amount}
                    readOnly={derived}
                    disabled={lockAmounts}
                    onChange={(e) => set({ amount: e.target.value })}
                    onBlur={() => {
                      touch('amount')
                      if (!derived && amount !== null) set({ amount })
                    }}
                  />
                )}
              </Field>
              <Field label="Category *" id={FIELD_IDS.category} error={shown('category')}>
                {(c) => (
                  <Select
                    {...c}
                    value={values.category}
                    placeholder="Choose a category"
                    options={CATEGORIES}
                    onValueChange={(v) => {
                      set({ category: v as ExpenseFormValues['category'] })
                      touch('category')
                    }}
                  />
                )}
              </Field>
              <Field label="Paid by *" id={FIELD_IDS.payerId} error={shown('payerId')}>
                {(c) => (
                  <Select
                    {...c}
                    value={values.payerId === null ? '' : String(values.payerId)}
                    placeholder="Choose who paid"
                    options={payerOptions}
                    disabled={lockAmounts}
                    onValueChange={(v) => {
                      set({ payerId: Number(v) })
                      touch('payerId')
                    }}
                  />
                )}
              </Field>
              <Field label="Expense date *" id={FIELD_IDS.occurredOn} error={shown('occurredOn')}>
                {(c) => (
                  <div className="relative">
                    <Input
                      {...c}
                      placeholder="YYYY-MM-DD"
                      inputMode="numeric"
                      autoComplete="off"
                      className="pr-11"
                      value={values.occurredOn}
                      onChange={(e) => set({ occurredOn: e.target.value.trim() })}
                      onBlur={() => touch('occurredOn')}
                    />
                    <button
                      type="button"
                      aria-label="Choose date"
                      onClick={openDatePicker}
                      className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-input focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-green"
                    >
                      <img src={calendarIcon} alt="" width={18} height={18} />
                    </button>
                    <input
                      ref={datePicker}
                      type="date"
                      data-testid="date-picker"
                      aria-hidden
                      tabIndex={-1}
                      max={ctx.today}
                      value={/^\d{4}-\d{2}-\d{2}$/.test(values.occurredOn) ? values.occurredOn : ''}
                      onChange={(e) => {
                        if (e.target.value) set({ occurredOn: e.target.value })
                        touch('occurredOn')
                      }}
                      className="pointer-events-none absolute right-2 bottom-0 size-px opacity-0"
                    />
                  </div>
                )}
              </Field>
            </div>
            <div className="flex flex-col gap-2.5">
              <p className="text-[13px] leading-5 font-medium text-ink">Receipt</p>
              <AttachmentUpload roomId={roomId} value={values.attachment} onChange={(attachment) => set({ attachment })} onBusyChange={setUploading} />
            </div>
            <ItemsEditor items={values.items} onChange={(items) => set({ items })} showErrors={submitted} error={shown('items')} />
            <Field label="Note (optional)" id={FIELD_IDS.note} error={shown('note')}>
              {(c) => <Input {...c} value={values.note} onChange={(e) => set({ note: e.target.value })} onBlur={() => touch('note')} />}
            </Field>
          </div>
          <p className="mt-[31px] text-xs leading-[18px] text-muted">JPG, PNG or PDF. Up to 10 MB per file.</p>
        </Panel>

        <SplitPreview
          members={previewMembers}
          selected={values.participantIds}
          amount={amount}
          method={values.splitMethod}
          shares={values.shares}
          locked={lockAmounts}
          participantsError={participantsError}
          onMethodChange={changeMethod}
          onToggle={toggle}
          onShareChange={(id, v) => set({ shares: { ...values.shares, [id]: v } })}
          onShareBlur={(id) => {
            const n = normalizeAmountInput(values.shares[id] ?? '')
            if (n !== null) set({ shares: { ...values.shares, [id]: n } })
          }}
          submitLabel={mode === 'edit' ? 'Save changes' : 'Request confirmation'}
          submitting={save.isPending}
          submitDisabled={uploading}
        />
      </form>
    </div>
  )
}
