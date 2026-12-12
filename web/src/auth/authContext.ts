import { createContext, useContext } from 'react'
import type { MeVO } from '../api/types'

export type AuthContextValue = {
  me: MeVO | undefined
  /** True while a stored token is being validated against GET /api/me. */
  loading: boolean
  /** Set when GET /api/me failed for a reason other than 401 (401 resets the session instead). */
  error: Error | null
  /** True after a 401 cleared the session, until the next successful sign-in. */
  expired: boolean
  retry: () => void
  login: (account: string, password: string) => Promise<void>
  loginWithToken: (token: string) => Promise<void>
  logout: () => void
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
