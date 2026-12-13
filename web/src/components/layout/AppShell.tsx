import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Outlet, useNavigate, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { useRoom } from '../../api/hooks/useRoom'
import { keys } from '../../api/keys'
import type { MeVO } from '../../api/types'
import { useAuth } from '../../auth/authContext'
import { saveLastRoom } from '../../lib/lastRoom'
import { StateCard } from '../states/StateCard'
import { Button } from '../ui/Button'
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
  const queryClient = useQueryClient()
  const { data: room, error, isError, refetch } = useRoom(roomId)

  useEffect(() => {
    if (room) saveLastRoom(room)
  }, [room])

  // The cached `me` may still list a room we were just removed from; ask the server before choosing where to go.
  const switchRoom = async () => {
    await queryClient.refetchQueries({ queryKey: keys.me })
    const fresh = queryClient.getQueryData<MeVO>(keys.me) ?? me
    const other = fresh?.rooms.find((r) => r.roomId !== roomId)
    navigate(other ? `/rooms/${other.roomId}` : '/')
  }
  // Nav links must never contain NaN; fall back to the user's first room while showing the access card.
  const navRoomId = validRoomId ? roomId : (me?.rooms[0]?.roomId ?? 0)

  let content
  if (!validRoomId || (isError && noAccess(error))) {
    content = <StateCard preset="noRoomAccess" onAction={() => void switchRoom()} />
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
  )
}
