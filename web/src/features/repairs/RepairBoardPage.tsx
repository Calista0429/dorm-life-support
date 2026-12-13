import { Link, useParams } from 'react-router'
import { useRepairBoard } from '../../api/hooks/useRepairs'
import { useRoom } from '../../api/hooks/useRoom'
import type { RepairCardVO } from '../../api/types'
import { StateCard } from '../../components/states/StateCard'
import { buttonClass } from '../../components/ui/Button'
import { Panel } from '../../components/ui/Panel'
import { BOARD_COLUMNS } from '../../lib/repairLabels'
import { RepairCard } from './RepairCard'

/** Four-column repair board (Figma 16:1823). Accepted and in-progress tickets share one column. */
export function RepairBoardPage() {
  const roomId = Number(useParams().roomId)
  const { data: room } = useRoom(roomId)
  const board = useRepairBoard(roomId)

  if (board.isError && !board.data) return <StateCard preset="loadFailed" onAction={() => void board.refetch()} />
  if (!board.data || !room)
    return <div role="status" aria-label="Loading repairs" className="h-[400px] animate-pulse rounded-panel bg-gray" />

  const { open, done, latestNote } = board.data
  const newPath = `/rooms/${roomId}/repairs/new`
  const closedPath = `/rooms/${roomId}/repairs/closed`
  const isEmpty = open.length === 0 && done.length === 0

  const columns = BOARD_COLUMNS.map((col) => {
    const source: RepairCardVO[] = col.statuses.includes('DONE') ? done : open
    return { ...col, cards: source.filter((r) => col.statuses.includes(r.status)) }
  })

  return (
    <div>
      <header className="relative mb-[29px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">Repairs</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">Keep everyone informed about what needs fixing and what&apos;s next.</p>
        <div className="absolute top-[7px] right-0 flex items-center gap-3">
          <Link to={closedPath} className={buttonClass('secondary', 'px-4')}>
            View closed tickets
          </Link>
          <Link to={newPath} className={buttonClass('primary', 'w-[132px]')}>
            Report an issue
          </Link>
        </div>
      </header>

      {isEmpty ? (
        <Panel className="flex flex-col items-start gap-3 px-[23px] py-8">
          <h2 className="text-[19px] leading-[29px] font-bold text-ink">No repairs yet</h2>
          <p className="text-sm leading-[21px] text-muted">Report what needs fixing and the whole room can follow it.</p>
          <Link to={newPath} className={buttonClass('soft', 'mt-2 w-[132px]')}>
            Report an issue
          </Link>
        </Panel>
      ) : (
        <div className="grid grid-cols-4 gap-6">
          {columns.map((col) => {
            const headingId = `repair-col-${col.title.replace(/\s/g, '-')}`
            return (
              <section key={col.title} aria-labelledby={headingId} className="flex min-h-[400px] flex-col rounded-[12px] bg-[#edf1eb] px-[18px] pt-[19px] pb-[18px]">
                <div className="flex items-center justify-between border-b border-line pb-[19px]">
                  <h2 id={headingId} className="text-[17px] leading-[26px] font-bold text-ink">
                    {col.title}
                  </h2>
                  <span aria-label="Tickets" className="inline-flex h-[26px] min-w-9 items-center justify-center rounded-badge bg-gray px-2 text-xs font-medium text-muted">
                    {col.cards.length}
                  </span>
                </div>
                <div className="mt-5 flex flex-col gap-4">
                  {col.cards.map((r) => (
                    <RepairCard key={r.id} roomId={roomId} repair={r} roomNo={room.roomNo} timezone={room.timezone} />
                  ))}
                  {col.title === 'In progress' && latestNote && (
                    <div className="px-1">
                      <p className="text-xs leading-[18px] text-muted">{`“${latestNote.note}”`}</p>
                      <p className="mt-2 rounded-input bg-paper px-3 py-2.5 text-xs leading-[18px] text-ink">{`${latestNote.actorName} · ${latestNote.repairTitle}`}</p>
                    </div>
                  )}
                  {col.title === 'Review due' && col.cards.length > 0 && (
                    <p className="px-1 text-xs leading-[18px] text-muted">Check that it works before accepting.</p>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
