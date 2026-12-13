import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiFetch } from '../api/client'
import { keys } from '../api/keys'
import type { AuthResult, MeVO } from '../api/types'
import { AuthContext, type AuthContextValue } from './authContext'
import { token } from './token'

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [hasToken, setHasToken] = useState(() => token.get() !== null)
  const [expired, setExpired] = useState(false)

  // apiFetch has already cleared the stored token when this fires; reset in-memory state on every route.
  useEffect(() => {
    const onUnauthorized = () => {
      setHasToken(false)
      setExpired(true)
      qc.clear()
    }
    window.addEventListener('tongshe:unauthorized', onUnauthorized)
    return () => window.removeEventListener('tongshe:unauthorized', onUnauthorized)
  }, [qc])

  // The server gates every API except /me while a reset password is in force; refetch /me so RequireAuth redirects.
  useEffect(() => {
    const onRequired = () => void qc.invalidateQueries({ queryKey: keys.me })
    window.addEventListener('tongshe:password-change-required', onRequired)
    return () => window.removeEventListener('tongshe:password-change-required', onRequired)
  }, [qc])

  const meQuery = useQuery({
    queryKey: keys.me,
    queryFn: ({ signal }) => apiFetch<MeVO>('/api/me', { signal }),
    enabled: hasToken,
    retry: false,
  })

  const loginWithToken = useCallback(
    async (t: string) => {
      token.set(t)
      setExpired(false)
      setHasToken(true)
      await qc.invalidateQueries({ queryKey: keys.me })
    },
    [qc],
  )

  const login = useCallback(
    async (account: string, password: string) => {
      const res = await apiFetch<AuthResult>('/api/auth/login', { method: 'POST', body: { account, password } })
      await loginWithToken(res.token)
    },
    [loginWithToken],
  )

  const logout = useCallback(() => {
    token.clear()
    setHasToken(false)
    qc.clear()
  }, [qc])

  const refetchMe = meQuery.refetch
  const retry = useCallback(() => void refetchMe(), [refetchMe])

  const value = useMemo<AuthContextValue>(
    () => ({
      me: hasToken ? meQuery.data : undefined,
      loading: hasToken && meQuery.isPending,
      error: hasToken && meQuery.isError ? meQuery.error : null,
      expired,
      retry,
      login,
      loginWithToken,
      logout,
    }),
    [hasToken, meQuery.data, meQuery.isPending, meQuery.isError, meQuery.error, expired, retry, login, loginWithToken, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
