import * as Popover from '@radix-ui/react-popover'
import { Link } from 'react-router'
import downIcon from '../../assets/icons/down.svg'
import type { RoomVO } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { MaskIcon } from '../ui/MaskIcon'

/** Figma "Room switcher": apartment + building on top, room number below, chevron. Lists the user's rooms. */
export function RoomSwitcher({ room, roomId }: { room?: RoomVO; roomId: number }) {
  const { me } = useAuth()
  const rooms = me?.rooms ?? []
  const apartment = room?.apartment.replace(/ Residence$/, '')
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label="Switch room"
        className="relative mx-4 block h-[78px] w-[192px] cursor-pointer rounded-[10px] bg-nav-card px-4 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-nav-muted"
      >
        <span className="absolute top-3 left-4 text-xs leading-[18px] text-nav-muted">
          {room ? `${apartment} · ${room.building}` : ' '}
        </span>
        <span className="absolute top-[35px] left-4 text-[19px] leading-[29px] font-bold text-white">
          {room ? `Room ${room.roomNo}` : ' '}
        </span>
        <MaskIcon src={downIcon} size={18} className="absolute top-[39px] left-[160px] text-white" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          className="z-50 w-[192px] rounded-input border border-line bg-paper p-1 shadow-lg"
        >
          {rooms.map((r) => (
            <Link
              key={r.roomId}
              to={`/rooms/${r.roomId}`}
              aria-current={r.roomId === roomId ? 'true' : undefined}
              className="block rounded-[6px] px-3 py-2 text-sm text-ink hover:bg-mint aria-[current=true]:font-bold"
            >
              {r.apartment} · {r.building}, Room {r.roomNo}
            </Link>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
