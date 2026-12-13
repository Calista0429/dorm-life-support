import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ApiError } from '../../api/client'
import { useExpense } from '../../api/hooks/useExpense'
import { useRepair } from '../../api/hooks/useRepair'
import { useRoom } from '../../api/hooks/useRoom'
import { useAuth } from '../../auth/authContext'
import { StateCard } from '../../components/states/StateCard'
import { buttonClass } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { ExpenseForm } from './ExpenseForm'
import { emptyItem, initialValues } from './expenseSchema'

const positiveInt = (s: string | null) => (s !== null && /^\d+$/.test(s) && Number(s) > 0 ? Number(s) : NaN)

function Skeleton() {
  return (
    <div role="status" aria-label="Loading expense form" className="animate-pulse">
      <div className="h-[45px] w-[280px] rounded-input bg-gray" />
      <div className="mt-[29px] grid grid-cols-[minmax(0,1fr)_408px] gap-6">
        <div className="h-[704px] rounded-panel bg-gray" />
        <div className="h-[704px] rounded-panel bg-gray" />
      </div>
    </div>
  )
}

/** Add (create, optionally `?copyFrom=<id>`) or edit an expense (Figma 16:685). */
export function ExpenseFormPage({ mode }: { mode: 'create' | 'edit' }) {
  const params = useParams()
  const roomId = Number(params.roomId)
  const [search] = useSearchParams()
  const { me } = useAuth()
  const room = useRoom(roomId)
  const sourceId = mode === 'edit' ? positiveInt(params.id ?? null) : positiveInt(search.get('copyFrom'))
  const source = useExpense(roomId, sourceId, { enabled: !Number.isNaN(sourceId), live: false })
  // A repair cost is linked from `?repairId=` (fresh) or inherited from the copied expense; a withdrawn ticket is never linked.
  const freshRepairId = mode === 'create' && Number.isNaN(sourceId) ? positiveInt(search.get('repairId')) : NaN
  const ticket = useRepair(roomId, freshRepairId, { enabled: !Number.isNaN(freshRepairId), live: false }) // pinned like the copy source: a refetch must not remount the form
  const [resetKey, setResetKey] = useState(0)

  if ((room.isError && !room.data) || (source.isError && !source.data))
    return <StateCard preset="loadFailed" onAction={() => void Promise.all([room.refetch(), source.refetch()])} />
  // A missing ticket (404) just means no link; any other failure must not silently yield an unlinked form.
  if (ticket.isError && !(ticket.error instanceof ApiError && ticket.error.status === 404))
    return <StateCard preset="loadFailed" onAction={() => void ticket.refetch()} />
  if (!Number.isNaN(freshRepairId) && ticket.isPending) return <Skeleton />
  if (!room.data || !me || (!Number.isNaN(sourceId) && !source.data)) return <Skeleton />
  if (mode === 'edit' && Number.isNaN(sourceId)) return <StateCard preset="loadFailed" onAction={() => window.location.reload()} />

  const expense = source.data
  if (mode === 'edit' && expense && (!expense.permissions.canEdit || expense.status === 'VOID')) {
    return (
      <Panel className="max-w-[560px] px-[23px] py-6" role="status">
        <h1 className="text-[19px] leading-[29px] font-bold text-ink">This expense can&apos;t be edited.</h1>
        <p className="mt-2 text-sm text-muted">
          {expense.status === 'VOID' ? 'It has been voided.' : 'Only the person who recorded it can change it.'}
        </p>
        <Link to={`/rooms/${roomId}/expenses/${expense.id}`} className={buttonClass('secondary', 'mt-5 w-40')}>
          View expense
        </Link>
      </Panel>
    )
  }

  const ticketData = ticket.data
  const copiedRepair = mode === 'create' ? expense?.repair : null
  let repair: { id: number; code: string; title: string } | null = null
  let repairWithdrawn = false
  if (copiedRepair) {
    if (copiedRepair.status === 'CANCELLED') repairWithdrawn = true
    else repair = copiedRepair
  } else if (ticketData) {
    if (ticketData.status === 'CANCELLED') repairWithdrawn = true
    else repair = ticketData
  }

  const onViewLatest = async () => {
    const result = await source.refetch()
    if (!result.isError) setResetKey((k) => k + 1)
  }

  let base = initialValues(room.data, me.id, expense, mode === 'create')
  // "Record a shared purchase" entry point: Supplies selected and the items section open.
  if (mode === 'create' && Number.isNaN(sourceId) && search.get('purchase') === '1') base = { ...base, category: 'SUPPLIES', items: [emptyItem()] }
  if (repair && !expense) base = { ...base, title: repair.title, category: 'REPAIRS' }

  return (
    <ExpenseForm
      key={`${roomId}-${mode}-${sourceId}-${repair?.id ?? 0}-${resetKey}`}
      scope={mode === 'edit' ? String(sourceId) : !Number.isNaN(sourceId) ? `copy-${sourceId}` : repair ? `repair-${repair.id}` : 'new'}
      roomId={roomId}
      room={room.data}
      me={me}
      mode={mode}
      expense={mode === 'edit' ? expense : undefined}
      base={base}
      lockAmounts={mode === 'edit' && expense !== undefined && !expense.permissions.canEditAmounts}
      onViewLatest={onViewLatest}
      repair={mode === 'create' ? repair : null}
      repairWithdrawn={repairWithdrawn}
    />
  )
}
