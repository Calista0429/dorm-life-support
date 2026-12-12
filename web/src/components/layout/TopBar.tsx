import bellIcon from '../../assets/icons/bell-top.svg'
import type { RoomVO } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { Avatar } from '../ui/Avatar'
import { MaskIcon } from '../ui/MaskIcon'
import { Tooltip } from '../ui/Tooltip'
import { SyncStatus } from './SyncStatus'

export function TopBar({ room }: { room?: RoomVO }) {
  const { me } = useAuth()
  return (
    <header className="flex h-[76px] shrink-0 items-center justify-between border-b border-line bg-paper px-8 pr-[38px]">
      <nav aria-label="Breadcrumb" className="flex items-center text-sm">
        <span className="w-[90px] text-muted">My room</span>
        {room ? <span className="font-medium whitespace-pre text-ink">{`/   ${room.roomNo}`}</span> : null}
      </nav>
      <div className="flex items-center gap-[15px]">
        <SyncStatus timeZone={room?.timezone} />
        <Tooltip content="Coming in phase 2">
          <button
            type="button"
            aria-disabled="true"
            aria-label="Notifications"
            onClick={(e) => e.preventDefault()}
            className="cursor-not-allowed rounded-input text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
          >
            <MaskIcon src={bellIcon} size={21} />
          </button>
        </Tooltip>
        <span className="ml-4">
          <Avatar name={me?.name ?? '?'} />
        </span>
      </div>
    </header>
  )
}
