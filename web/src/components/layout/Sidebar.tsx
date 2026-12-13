import { Link, NavLink, useLocation } from 'react-router'
import bagIcon from '../../assets/icons/bag.svg'
import bellIcon from '../../assets/icons/bell.svg'
import billIcon from '../../assets/icons/bill.svg'
import chartIcon from '../../assets/icons/chart.svg'
import homeIcon from '../../assets/icons/home.svg'
import lockIcon from '../../assets/icons/lock-small.svg'
import logoutIcon from '../../assets/icons/logout.svg'
import peopleIcon from '../../assets/icons/people.svg'
import toolIcon from '../../assets/icons/tool.svg'
import type { RoomVO } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { Avatar } from '../ui/Avatar'
import { Brand } from '../ui/Brand'
import { MaskIcon } from '../ui/MaskIcon'
import { Tooltip } from '../ui/Tooltip'
import { RoomSwitcher } from './RoomSwitcher'

const itemClass =
  'relative mx-3 flex h-11 w-[200px] items-center gap-[14px] rounded-input pl-[18px] text-sm text-nav-muted'

type Item =
  | { label: string; icon: string; to: string; end?: boolean }
  | { label: string; icon: string; disabledHint: string }

const items: Item[] = [
  { label: 'Overview', icon: homeIcon, to: '', end: true },
  { label: 'Expenses', icon: billIcon, to: 'expenses' },
  { label: 'Shared purchases', icon: bagIcon, to: 'purchases' },
  { label: 'Repairs', icon: toolIcon, to: 'repairs' },
  { label: 'Monthly reports', icon: chartIcon, disabledHint: 'Coming in phase 3' },
  { label: 'Room & members', icon: peopleIcon, to: 'members' },
  { label: 'Notifications', icon: bellIcon, disabledHint: 'Coming in phase 3' },
]

export function Sidebar({ roomId, room }: { roomId: number; room?: RoomVO }) {
  const { me, logout } = useAuth()
  const base = `/rooms/${roomId}`
  // The attachment viewer belongs to an expense (receipt) or, when opened from a repair photo, to Repairs.
  const location = useLocation()
  const onViewer = location.pathname.startsWith(`${base}/attachments/`)
  const fromRepair = (location.state as { from?: string } | null)?.from === 'repair'
  const onReceipt = onViewer && !fromRepair
  const onRepairPhoto = onViewer && fromRepair
  return (
    <aside className="sticky top-0 flex h-screen min-h-[1000px] w-56 shrink-0 flex-col bg-nav">
      <Brand tone="dark" className="px-6 pt-[29px]" />

      <div className="mt-9">
        <RoomSwitcher room={room} roomId={roomId} />
      </div>

      <nav aria-label="Room" className="mt-[38px] flex flex-col gap-2.5">
        {items.map((item) =>
          'to' in item ? (
            <NavLink
              key={item.label}
              to={item.to ? `${base}/${item.to}` : base}
              end={item.end}
              className={({ isActive }) =>
                `${itemClass} focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-nav-muted ${isActive || (item.to === 'expenses' && onReceipt) || (item.to === 'repairs' && onRepairPhoto) ? 'bg-nav-active font-bold text-white' : ''}`
              }
            >
              <MaskIcon src={item.icon} size={20} />
              {item.label}
            </NavLink>
          ) : (
            <Tooltip key={item.label} content={item.disabledHint}>
              <span
                role="link"
                aria-disabled="true"
                tabIndex={0}
                className={`${itemClass} cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-nav-muted`}
              >
                <MaskIcon src={item.icon} size={20} />
                {item.label}
              </span>
            </Tooltip>
          ),
        )}
      </nav>

      <div className="mt-auto pb-8">
        <div aria-hidden className="mx-6 h-px bg-nav-line" />
        <p className="mt-[22px] flex items-center gap-2 pl-7 text-xs leading-[18px] text-nav-muted">
          <MaskIcon src={lockIcon} size={16} />
          {room ? `Room ${room.roomNo} members only` : 'Members only'}
        </p>
        <div className="mt-[39px] flex items-center px-6">
          <Link
            to={`${base}/account`}
            aria-label="Account settings"
            className="flex min-w-0 flex-1 items-center rounded-input focus-visible:outline-2 focus-visible:outline-nav-muted"
          >
            <Avatar name={me?.name ?? '?'} tone="avatar" />
            <div className="ml-3 min-w-0 flex-1">
              <p className="truncate text-sm leading-[21px] font-bold text-white">{me?.name}</p>
              <p className="text-[11px] leading-[17px] text-nav-muted">
                {room ? (room.myRole === 'ADMIN' ? 'Room admin' : 'Member') : ' '}
              </p>
            </div>
          </Link>
          <button
            type="button"
            aria-label="Sign out"
            onClick={logout}
            className="cursor-pointer rounded-input p-1 text-white focus-visible:outline-2 focus-visible:outline-nav-muted"
          >
            <MaskIcon src={logoutIcon} size={18} />
          </button>
        </div>
      </div>
    </aside>
  )
}
