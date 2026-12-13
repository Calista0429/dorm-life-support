import { token } from '../auth/token'

export class ApiError extends Error {
  status: number
  errorCode: string
  constructor(status: number, errorCode: string, msg: string) {
    super(msg)
    this.name = 'ApiError'
    this.status = status
    this.errorCode = errorCode
  }
}

type Envelope<T> = { code: number; msg: string | null; errorCode: string | null; data: T }

export type ApiOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  body?: unknown
  idempotencyKey?: string
  signal?: AbortSignal
}

const NETWORK_MSG = 'Network error. Check your connection and try again.'

export async function apiFetch<T>(path: string, opts: ApiOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  const bearer = token.get()
  if (bearer) headers.Authorization = `Bearer ${bearer}`
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey

  const isForm = typeof FormData !== 'undefined' && opts.body instanceof FormData
  let body: BodyInit | undefined
  if (opts.body !== undefined) {
    if (isForm) {
      body = opts.body as FormData
    } else {
      headers['Content-Type'] = 'application/json'
      body = JSON.stringify(opts.body)
    }
  }

  let res: Response
  try {
    res = await fetch(`${import.meta.env.VITE_API_BASE_URL ?? ''}${path}`, {
      method: opts.method ?? 'GET',
      headers,
      body,
      signal: opts.signal,
    })
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e
    throw new ApiError(0, 'NETWORK', NETWORK_MSG)
  }

  let envelope: Envelope<T>
  try {
    envelope = (await res.json()) as Envelope<T>
  } catch {
    throw new ApiError(res.status, 'NETWORK', NETWORK_MSG)
  }

  if (res.ok && envelope.code === 1) return envelope.data

  const err = new ApiError(res.status, envelope.errorCode ?? 'INTERNAL', envelope.msg ?? 'Something went wrong. Please try again')
  // A 401 for a token that is no longer the current one (e.g. a poll sent before a password change) must not sign the device out.
  if (res.status === 401 && err.errorCode !== 'LOGIN_FAILED' && token.get() === bearer) {
    token.clear()
    window.dispatchEvent(new Event('tongshe:unauthorized'))
  }
  if (res.status === 403 && err.errorCode === 'PASSWORD_CHANGE_REQUIRED') {
    window.dispatchEvent(new Event('tongshe:password-change-required'))
  }
  throw err
}
