import { Link, useParams, useSearchParams } from 'react-router'
import { useClosedRepairs } from '../../api/hooks/useRepairs'
import { useRoom } from '../../api/hooks/useRoom'
import { StateCard } from '../../components/states/StateCard'
import { Badge } from '../../components/ui/Badge'
import { Button, buttonClass } from '../../components/ui/Button'
import { Pagination } from '../../components/ui/Pagination'
import { Panel } from '../../components/ui/Panel'
import { activityStamp } from '../../lib/dates'
import { STATUS_LABEL } from '../../lib/repairLabels'
import { STATUS_TONE } from './statusTone'

const PAGE_SIZE = 10

/** Completed and withdrawn tickets, newest first. */
export function ClosedRepairsPage() {
  const roomId = Number(useParams().roomId)
  const [params, setParams] = useSearchParams()
  const rawPage = Number(params.get('page'))
  const page = Number.isSafeInteger(rawPage) && rawPage >= 1 ? rawPage : 1
  const { data: room } = useRoom(roomId)
  const list = useClosedRepairs(roomId, page, PAGE_SIZE)

  const goTo = (p: number) => {
    const next = new URLSearchParams(params)
    if (p === 1) next.delete('page')
    else next.set('page', String(p))
    setParams(next)
  }

  if (list.isError && !list.data) return <StateCard preset="loadFailed" onAction={() => void list.refetch()} />
  if (!list.data || !room)
    return <div role="status" aria-label="Loading closed tickets" className="h-[400px] animate-pulse rounded-panel bg-gray" />

  const { total, records } = list.data
  return (
    <div>
      <header className="relative mb-[29px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">Closed tickets</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">Repairs that are completed or withdrawn.</p>
        <Link to={`/rooms/${roomId}/repairs`} className={buttonClass('secondary', 'absolute top-[7px] right-0 w-32')}>
          Back to board
        </Link>
      </header>
      {total === 0 ? (
        <Panel className="px-[23px] py-8">
          <h2 className="text-[19px] leading-[29px] font-bold text-ink">No closed tickets</h2>
          <p className="mt-2 text-sm leading-[21px] text-muted">Completed and withdrawn repairs will appear here.</p>
        </Panel>
      ) : records.length === 0 ? (
        <Button variant="ghost" onClick={() => goTo(1)} className="h-auto! px-0">
          Go to the first page
        </Button>
      ) : (
        <>
          <Panel className="divide-y divide-line">
            {records.map((r) => (
              <Link
                key={r.id}
                to={`/rooms/${roomId}/repairs/${r.id}`}
                className="flex items-center gap-4 px-6 py-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-green"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[15px] leading-[23px] font-bold text-ink">{r.title}</p>
                  <p className="text-xs leading-[18px] text-muted">{`${r.code} · ${r.location} · Reported by ${r.reporterName}`}</p>
                </div>
                <span className="text-xs text-muted">{activityStamp(r.closedAt ?? r.updatedAt, room.timezone)}</span>
                <Badge tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Badge>
              </Link>
            ))}
          </Panel>
          <Pagination page={page} total={total} pageSize={PAGE_SIZE} unit={['ticket', 'tickets']} onPage={goTo} className="pt-6" />
        </>
      )}
    </div>
  )
}
