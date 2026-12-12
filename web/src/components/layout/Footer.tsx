import type { RoomVO } from '../../api/types'
import { currentMonth, monthLabel } from '../../lib/dates'

export function Footer({ room }: { room?: RoomVO }) {
  return (
    <footer className="flex items-center justify-between pb-[15px] text-[11px] leading-[17px] text-muted">
      <p className="whitespace-pre">
        {room ? `Tongshe  /  ${room.apartment} · ${room.building}, Room ${room.roomNo}` : 'Tongshe'}
      </p>
      {room ? <p>{monthLabel(currentMonth(room.timezone))}</p> : null}
    </footer>
  )
}
