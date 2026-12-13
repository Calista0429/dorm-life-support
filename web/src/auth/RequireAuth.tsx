import { Navigate, Outlet, useLocation } from 'react-router'
import { AuthError, AuthLoading } from './AuthStatus'
import { useAuth } from './authContext'
import { token } from './token'

export function RequireAuth() {
  const { me, loading, error, expired, retry } = useAuth()
  const location = useLocation()

  if (token.get() === null) {
    if (expired) return <Navigate to="/login?expired=1" replace />
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  if (error) return <AuthError onRetry={retry} />
  if (loading || !me) return <AuthLoading />
  if (me.mustChangePassword && location.pathname !== '/change-password') return <Navigate to="/change-password" replace />
  return <Outlet />
}
