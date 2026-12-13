import { useMutation } from '@tanstack/react-query'
import { apiFetch } from '../client'
import type { AuthResult } from '../types'

/** `currentPassword` is omitted in the forced flow; the server ignores it there. */
export function useChangePassword() {
  return useMutation({
    mutationFn: (body: { currentPassword?: string; newPassword: string }) =>
      apiFetch<AuthResult>('/api/me/password', { method: 'PUT', body }),
  })
}
