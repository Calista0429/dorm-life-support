import { Link, useParams } from 'react-router'
import { buttonClass } from '../ui/Button'
import { Panel } from '../ui/Panel'

/** Catch-all inside a room: a mistyped or outdated link lands here instead of on a blank page. */
export function RoomPageNotFound() {
  const roomId = Number(useParams().roomId)
  return (
    <Panel className="max-w-[560px] px-[23px] py-6" role="status">
      <h1 className="text-[19px] leading-[29px] font-bold text-ink">Page not found</h1>
      <p className="mt-2 text-sm text-muted">This page doesn&apos;t exist, or the link may be out of date.</p>
      <Link to={`/rooms/${roomId}`} className={buttonClass('secondary', 'mt-5 w-[143px] text-xs')}>
        Back to overview
      </Link>
    </Panel>
  )
}
