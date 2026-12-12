import { useEffect } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { useAuth } from './authContext'
import { token } from './token'

export function RequireAuth() {
  const { me, loading, logout } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    const onUnauthorized = () => {
      logout()
      navigate('/login?expired=1', { replace: true })
    }
    window.addEventListener('tongshe:unauthorized', onUnauthorized)
    return () => window.removeEventListener('tongshe:unauthorized', onUnauthorized)
  }, [logout, navigate])

  if (token.get() === null) {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/login?next=${next}`} replace />
  }
  if (loading || !me) return null
  return <Outlet />
}
