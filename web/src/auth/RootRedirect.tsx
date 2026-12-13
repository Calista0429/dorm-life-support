import { Navigate } from 'react-router'
import { AuthError, AuthLoading } from './AuthStatus'
import { useAuth } from './authContext'
import { token } from './token'

/** `/` and unknown paths: change-password page when forced, else the first room, else the join page, else the login page. Never blank. */
export function RootRedirect() {
  const { me, loading, error, retry } = useAuth()
  if (token.get() === null) return <Navigate to="/login" replace />
  if (error) return <AuthError onRetry={retry} />
  if (loading || !me) return <AuthLoading />
  if (me.mustChangePassword) return <Navigate to="/change-password" replace />
  const first = me.rooms[0]
  return <Navigate to={first ? `/rooms/${first.roomId}` : '/join'} replace />
}
