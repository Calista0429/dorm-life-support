import { useMutation } from '@tanstack/react-query'
import { apiFetch } from '../client'
import type { AuthResult } from '../types'

type Body = { currentPassword?: string; newPassword: string }

/**
 * `currentPassword` is omitted in the forced flow; the server ignores it there.
 * The passwords are request variables, which TanStack keeps cached with the mutation, so once the request settles
 * the mutation is detached (`reset`) and, with `gcTime: 0`, dropped from the cache.
 */
export function useChangePassword() {
  const mutation = useMutation({
    gcTime: 0,
    mutationFn: (body: Body) => apiFetch<AuthResult>('/api/me/password', { method: 'PUT', body }),
  })
  const { mutateAsync, reset } = mutation
  return async (body: Body): Promise<AuthResult> => {
    try {
      return await mutateAsync(body)
    } finally {
      reset()
    }
  }
}
