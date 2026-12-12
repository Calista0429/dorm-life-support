import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { apiFetch } from '../api/client'
import { keys } from '../api/keys'
import type { AuthResult, MeVO } from '../api/types'
import { AuthContext, type AuthContextValue } from './authContext'
import { token } from './token'

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [hasToken, setHasToken] = useState(() => token.get() !== null)

  const meQuery = useQuery({
    queryKey: keys.me,
    queryFn: ({ signal }) => apiFetch<MeVO>('/api/me', { signal }),
    enabled: hasToken,
    retry: false,
  })

  const loginWithToken = useCallback(
    async (t: string) => {
      token.set(t)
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

  const value = useMemo<AuthContextValue>(
    () => ({
      me: hasToken ? meQuery.data : undefined,
      loading: hasToken && meQuery.isPending,
      login,
      loginWithToken,
      logout,
    }),
    [hasToken, meQuery.data, meQuery.isPending, login, loginWithToken, logout],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
