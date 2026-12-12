import { useEffect } from 'react'
import { Outlet, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { useRoom } from '../../api/hooks/useRoom'
import { useAuth } from '../../auth/authContext'
import { saveLastRoom } from '../../lib/lastRoom'
import { StateCard } from '../states/StateCard'
import { Button } from '../ui/Button'
import { ToastProvider } from '../ui/Toast'
import { Footer } from './Footer'
import { Sidebar } from './Sidebar'
import { TopBar } from './TopBar'

const noAccess = (error: unknown) =>
  error instanceof ApiError && (error.status === 404 || error.errorCode === 'FORBIDDEN_ROOM')

/** Sidebar + top bar + routed content + footer for `/rooms/:roomId/*`. */
export function AppShell() {
  const rawRoomId = useParams().roomId ?? ''
  const validRoomId = /^\d+$/.test(rawRoomId) && Number(rawRoomId) > 0 && Number.isSafeInteger(Number(rawRoomId))
  const roomId = validRoomId ? Number(rawRoomId) : NaN
  const { me } = useAuth()
  const navigate = useNavigate()
  const { data: room, error, isError, refetch } = useRoom(roomId)

  useEffect(() => {
    if (room) saveLastRoom(room)
  }, [room])

  const otherRoom = me?.rooms.find((r) => r.roomId !== roomId)
  // Nav links must never contain NaN; fall back to the user's first room while showing the access card.
  const navRoomId = validRoomId ? roomId : (me?.rooms[0]?.roomId ?? 0)

  let content
  if (!validRoomId || (isError && noAccess(error))) {
    content = <StateCard preset="noRoomAccess" onAction={() => navigate(otherRoom ? `/rooms/${otherRoom.roomId}` : '/')} />
  } else if (isError) {
    content = (
      <div className="flex flex-col items-start gap-3" role="alert">
        <p className="text-sm text-muted">We could not load this room. Check your connection and try again.</p>
        <Button variant="soft" onClick={() => void refetch()}>
          Try again
        </Button>
      </div>
    )
  } else {
    content = <Outlet context={{ roomId, room }} />
  }

  return (
    <ToastProvider>
      <div className="flex min-h-screen">
        <Sidebar roomId={navRoomId} room={room} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar room={room} />
          <main className="flex-1 px-8 pt-[33px] pb-6">{content}</main>
          <div className="px-8">
            <Footer room={room} />
          </div>
        </div>
      </div>
    </ToastProvider>
  )
}
