import { useRef, useState, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { useRepair } from '../../api/hooks/useRepair'
import { useRepairActions } from '../../api/hooks/useRepairActions'
import { useRoom } from '../../api/hooks/useRoom'
import type { RepairDetailVO, RepairStatus } from '../../api/types'
import infoIcon from '../../assets/icons/state-info.svg'
import { useAuth } from '../../auth/authContext'
import { StateCard } from '../../components/states/StateCard'
import { Badge } from '../../components/ui/Badge'
import { buttonClass } from '../../components/ui/Button'
import { MaskIcon } from '../../components/ui/MaskIcon'
import { Panel } from '../../components/ui/Panel'
import { isNotFound, parseId } from '../../lib/ids'
import { formatMoney } from '../../lib/money'
import { STATUS_LABEL } from '../../lib/repairLabels'
import { settleLine } from '../../lib/settleLine'
import { AssigneeDialog } from './AssigneeDialog'
import { RepairActions } from './RepairActions'
import { RepairSitePhotos } from './RepairSitePhotos'
import { RepairStepper } from './RepairStepper'
import { RepairTimeline } from './RepairTimeline'
import { STATUS_TONE } from './statusTone'

function banner(r: RepairDetailVO): { title: string; line: string } {
  const copy: Record<RepairStatus, { title: string; line: string }> = {
    SUBMITTED: { title: 'Issue reported', line: 'Mark it accepted once a technician agrees to come.' },
    ACCEPTED: { title: 'Repair accepted', line: 'Mark it started when the work begins.' },
    IN_PROGRESS: {
      title: r.assigneeName ? `${r.assigneeName} is working on it` : 'Repair in progress',
      line: 'Mark the work done when the repair is finished.',
    },
    REVIEW: { title: 'Repair done. Ready for review.', line: 'The ticket closes once you confirm it works.' },
    DONE: { title: 'Repair complete', line: 'The reporter accepted this repair.' },
    CANCELLED: { title: 'Ticket withdrawn', line: 'This ticket was closed without a repair.' },
  }
  return copy[r.status]
}

function NotFound({ roomId }: { roomId: number }) {
  return (
    <Panel className="max-w-[560px] px-[23px] py-6" role="status">
      <h1 className="text-[19px] leading-[29px] font-bold text-ink">This repair doesn&apos;t exist or isn&apos;t in this room.</h1>
      <p className="mt-2 text-sm text-muted">It may have been removed, or the link may be wrong.</p>
      <Link to={`/rooms/${roomId}/repairs`} className={buttonClass('secondary', 'mt-5 w-[143px] text-xs')}>
        Back to board
      </Link>
    </Panel>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-[13px] text-[13px] leading-5">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className="min-w-0 text-right font-medium break-words text-ink">{children}</dd>
    </div>
  )
}

/** Repair detail (Figma 16:1958, review state 16:2095). Every action is gated by `permissions` and by who you are. */
export function RepairDetailPage() {
  const params = useParams()
  const roomId = Number(params.roomId)
  const id = parseId(params.id)
  const idOk = !Number.isNaN(id)
  const { me } = useAuth()
  const room = useRoom(roomId)
  const { data: repair, error, isError, refetch } = useRepair(roomId, id, { enabled: idOk })
  const { saveAssignee, addPhoto } = useRepairActions(roomId, id)
  const [stale, setStale] = useState(false)
  const [assigneeOpen, setAssigneeOpen] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)

  if (!idOk) return <NotFound roomId={roomId} />
  if (isError && !repair) {
    if (isNotFound(error)) return <NotFound roomId={roomId} />
    return <StateCard preset="loadFailed" onAction={() => void refetch()} />
  }
  if (!repair || !me) return <div role="status" aria-label="Loading repair" className="h-[702px] animate-pulse rounded-panel bg-gray" />

  const timeZone = room.data?.timezone ?? 'Asia/Shanghai'
  const isReviewer = repair.reporter.id === me.id || room.data?.myRole === 'ADMIN'
  const perm = repair.permissions
  const { title, line } = banner(repair)
  const closed = repair.status === 'DONE' || repair.status === 'CANCELLED'

  const viewLatest = async () => {
    const result = await refetch()
    if (!result.isError) setStale(false)
  }

  return (
    <div>
      <header className="relative mb-[28px]">
        <h1 ref={heading} tabIndex={-1} className="text-[30px] leading-[45px] font-bold text-ink outline-none">
          {repair.title}
        </h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">
          {`Ticket ${repair.code}`}
          {room.data ? `   ·   ${room.data.apartment} · ${room.data.building}, Room ${room.data.roomNo}` : ''}
        </p>
        <Link to={`/rooms/${roomId}/repairs`} className={buttonClass('secondary', 'absolute top-[7px] right-0 w-[128px] text-xs')}>
          Back to board
        </Link>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)_376px] items-start gap-6">
        <Panel className="flex min-h-[702px] flex-col px-[23px] pt-[23px] pb-6">
          <Badge tone={STATUS_TONE[repair.status]} className="self-start">
            {STATUS_LABEL[repair.status]}
          </Badge>
          <h2 className="mt-[25px] text-[27px] leading-[41px] font-bold text-ink">{title}</h2>
          <p className="text-sm leading-[21px] text-muted">{line}</p>
          {repair.status !== 'CANCELLED' && (
            <div className="mt-[39px]">
              <RepairStepper status={repair.status} />
            </div>
          )}
          <div className="mt-[34px] h-px bg-line" />
          <h2 className="mt-[21px] text-[19px] leading-[29px] font-bold text-ink">Progress updates</h2>
          <RepairTimeline updates={repair.updates} timeZone={timeZone} />

          {stale ? (
            <div className="mt-6">
              <StateCard preset="repairUpdated" onAction={() => void viewLatest()} />
            </div>
          ) : (
            !closed && <RepairActions roomId={roomId} repair={repair} isReviewer={isReviewer} onStale={() => setStale(true)} heading={heading} />
          )}
        </Panel>

        <Panel className="min-h-[702px] px-[23px] pt-[21px] pb-6">
          <h2 className="text-[19px] leading-[29px] font-bold text-ink">Site record</h2>
          <div className="mt-[21px]">
            <RepairSitePhotos roomId={roomId} repairId={repair.id} photos={repair.photos} canAdd={perm.canAddPhoto} onAdd={(attachmentId) => addPhoto.mutateAsync(attachmentId)} />
          </div>

          <h2 className="mt-[34px] text-[19px] leading-[29px] font-bold text-ink">Ticket details</h2>
          <dl className="mt-3">
            <Row label="Location">{repair.location}</Row>
            <Row label="Reported by">{repair.reporter.name}</Row>
            <Row label="Assigned to">
              <span className="flex flex-col items-end">
                <span>{repair.assigneeName ?? 'Not set'}</span>
                {repair.assigneePhone && <span className="text-muted">{repair.assigneePhone}</span>}
                {perm.canEditAssignee && (
                  <button
                    type="button"
                    aria-label="Edit assignee"
                    onClick={() => setAssigneeOpen(true)}
                    className="cursor-pointer font-bold text-green hover:underline focus-visible:outline-2 focus-visible:outline-green"
                  >
                    {repair.assigneeName || repair.assigneePhone ? 'Edit' : 'Add'}
                  </button>
                )}
              </span>
            </Row>
            <Row label="Linked expense">
              {repair.linkedExpenses.length === 0 ? (
                'None'
              ) : (
                <ul className="flex flex-col gap-2">
                  {repair.linkedExpenses.map((e) => (
                    <li key={e.id}>
                      <Link to={`/rooms/${roomId}/expenses/${e.id}`} className="block text-green hover:underline">
                        <span className="font-bold">{e.code}</span>
                        <span className="text-ink">{` · ${formatMoney(e.totalAmount)}`}</span>
                        <span className="block text-xs font-normal text-muted">{settleLine(e)}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Row>
          </dl>
          <p className="mt-1 text-[13px] leading-5 break-words text-muted">{repair.description}</p>

          {perm.canRecordCost && (
            <Link to={`/rooms/${roomId}/expenses/new?repairId=${repair.id}`} className={buttonClass('secondary', 'mt-6 w-full')}>
              Record repair cost
            </Link>
          )}
          <div className="mt-6 flex items-center gap-3 rounded-input bg-mint px-3.5 py-3.5">
            <MaskIcon src={infoIcon} size={18} className="shrink-0 text-green" />
            <p className="text-[13px] leading-5 text-green">Record and confirm repair costs separately.</p>
          </div>
        </Panel>
      </div>

      <AssigneeDialog
        open={assigneeOpen}
        onOpenChange={setAssigneeOpen}
        name={repair.assigneeName}
        phone={repair.assigneePhone}
        onSave={(v) => saveAssignee.mutateAsync(v).then(() => undefined)}
      />
    </div>
  )
}
