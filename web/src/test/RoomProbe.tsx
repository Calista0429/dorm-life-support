import { useLocation, useParams } from 'react-router'

/** Stand-in room page for route tests: prints the room id and path it was reached at. */
export function RoomProbe() {
  const { roomId } = useParams()
  const { pathname } = useLocation()
  return <p>{`ROOM ${roomId} at ${pathname}`}</p>
}
