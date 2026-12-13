import { Link, useNavigate, useParams } from 'react-router'
import { useOverview } from '../../api/hooks/useOverview'
import { useRoom } from '../../api/hooks/useRoom'
import { useAuth } from '../../auth/authContext'
import { StateCard } from '../../components/states/StateCard'
import { buttonClass } from '../../components/ui/Button'
import { greetingFor, longDate } from '../../lib/dates'
import { ActivityFeed } from './ActivityFeed'
import { LedgerCard } from './LedgerCard'
import { RecentExpenses } from './RecentExpenses'
import { TodayTasks } from './TodayTasks'

function countLine(n: number): string {
  if (n === 0) return "You're all caught up."
  return `You have ${n} expense ${n === 1 ? 'share' : 'shares'} to confirm.`
}

function Skeleton() {
  return (
    <div role="status" aria-label="Loading overview" className="animate-pulse">
      <div className="h-[45px] w-[360px] rounded-input bg-gray" />
      <div className="mt-1 h-[21px] w-[420px] rounded-input bg-gray" />
      <div className="mt-[29px] grid grid-cols-[minmax(0,1fr)_384px] gap-6">
        <div className="h-[208px] rounded-panel bg-gray" />
        <div className="h-[208px] rounded-panel bg-gray" />
        <div className="h-[468px] rounded-panel bg-gray" />
        <div className="h-[468px] rounded-panel bg-gray" />
      </div>
    </div>
  )
}

/** Home screen after sign-in (Figma 16:380). */
export function OverviewPage() {
  const roomId = Number(useParams().roomId)
  const navigate = useNavigate()
  const { me } = useAuth()
  const { data: room } = useRoom(roomId)
  const { data, dataUpdatedAt, isError, refetch } = useOverview(roomId)

  if (isError && !data) return <StateCard preset="loadFailed" onAction={() => void refetch()} />
  if (!data || !room) return <Skeleton />

  const now = new Date(dataUpdatedAt) // the moment this data was fetched; refreshes on refetch
  const { summary } = data
  const empty = data.recentExpenses.length === 0 && summary.expenseCount === 0

  return (
    <div>
      <header className="relative mb-[29px]">
        <h1 className="text-[30px] leading-[45px] font-bold text-ink">{`${greetingFor(room.timezone, now)}, ${me?.name ?? ''}`}</h1>
        <p className="mt-1 text-sm leading-[21px] text-muted">
          {`${longDate(now.toISOString(), room.timezone)}. ${countLine(summary.outstandingToConfirmCount)}`}
        </p>
        <Link to={`/rooms/${roomId}/expenses/new`} className={buttonClass('primary', 'absolute top-[7px] right-0 w-[132px]')}>
          Add expense
        </Link>
      </header>
      {empty ? (
        <StateCard preset="noExpenses" onAction={() => navigate(`/rooms/${roomId}/expenses/new`)} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)_384px] gap-6">
          <LedgerCard roomId={roomId} roomNo={room.roomNo} summary={summary} members={room.members} />
          <TodayTasks roomId={roomId} toConfirm={data.toConfirm} toVerify={data.toVerify} repairTasks={data.repairTasks} />
          <RecentExpenses roomId={roomId} expenses={data.recentExpenses} />
          <ActivityFeed activity={data.activity} toConfirm={data.toConfirm} roomId={roomId} timeZone={room.timezone} now={now} />
        </div>
      )}
    </div>
  )
}
