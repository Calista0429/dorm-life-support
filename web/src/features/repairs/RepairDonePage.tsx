import { Link, Navigate, useParams } from 'react-router'
import { useRepair } from '../../api/hooks/useRepair'
import checkIcon from '../../assets/icons/check-large.svg'
import { RoomPageNotFound } from '../../components/states/RoomPageNotFound'
import { StateCard } from '../../components/states/StateCard'
import { buttonClass } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { isNotFound, parseId } from '../../lib/ids'

/** Shown after the reporter accepts the repair (Figma 16:2342). */
export function RepairDonePage() {
  const params = useParams()
  const roomId = Number(params.roomId)
  const id = parseId(params.id)
  const { data: repair, error, isError, refetch } = useRepair(roomId, id, { enabled: !Number.isNaN(id) })

  if (Number.isNaN(id)) return <RoomPageNotFound />
  if (isError && !repair) {
    if (isNotFound(error)) return <RoomPageNotFound />
    return <StateCard preset="loadFailed" onAction={() => void refetch()} />
  }
  if (!repair) return <div role="status" aria-label="Loading ticket" className="h-[530px] animate-pulse rounded-panel bg-gray" />
  // Only an accepted repair has a done page; anything else goes back to its ticket.
  if (repair.status !== 'DONE') return <Navigate to={`/rooms/${roomId}/repairs/${repair.id}`} replace />

  return (
    <div>
      <header className="mb-[43px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">Repair complete</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">{`${repair.title} accepted. Room progress is up to date.`}</p>
      </header>
      <Panel className="mx-auto flex min-h-[530px] w-[816px] max-w-full flex-col items-center px-8 pt-[49px] pb-10">
        <span className="flex size-[88px] items-center justify-center rounded-full bg-mint">
          <img src={checkIcon} alt="" width={44} height={44} />
        </span>
        <h2 className="mt-[43px] text-center text-[32px] leading-[48px] font-bold text-ink">One less thing to worry about.</h2>
        <p className="mt-[18px] text-center text-[15px] leading-[23px] text-muted">{`Ticket ${repair.code} is closed. Its history stays in your room.`}</p>
        <Link to={`/rooms/${roomId}/repairs`} className={buttonClass('primary', 'mt-[58px] w-[320px]')}>
          Back to repair board
        </Link>
      </Panel>
    </div>
  )
}
