import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { token } from '../auth/token'
import { server } from '../test/server'
import { ApiError, apiFetch } from './client'

afterEach(() => token.clear())

describe('apiFetch', () => {
  it('unwraps data on success and sends the bearer token', async () => {
    token.set('abc')
    let auth: string | null = null
    server.use(
      http.get('*/api/ping', ({ request }) => {
        auth = request.headers.get('Authorization')
        return HttpResponse.json({ code: 1, msg: null, errorCode: null, data: { ok: true } })
      }),
    )
    await expect(apiFetch('/api/ping')).resolves.toEqual({ ok: true })
    expect(auth).toBe('Bearer abc')
  })

  it('throws ApiError from a 409 envelope', async () => {
    server.use(
      http.post('*/api/x', () =>
        HttpResponse.json({ code: 0, msg: 'Expense updated', errorCode: 'VERSION_CONFLICT', data: null }, { status: 409 }),
      ),
    )
    const err = (await apiFetch('/api/x', { method: 'POST', body: {} }).catch((e: unknown) => e)) as ApiError
    expect(err).toBeInstanceOf(ApiError)
    expect(err.status).toBe(409)
    expect(err.errorCode).toBe('VERSION_CONFLICT')
    expect(err.message).toBe('Expense updated')
  })

  it('sends Idempotency-Key and a JSON body when given', async () => {
    let key: string | null = null
    let body: unknown
    server.use(
      http.post('*/api/y', async ({ request }) => {
        key = request.headers.get('Idempotency-Key')
        body = await request.json()
        return HttpResponse.json({ code: 1, msg: null, errorCode: null, data: null })
      }),
    )
    await apiFetch('/api/y', { method: 'POST', body: { a: 1 }, idempotencyKey: 'k-1' })
    expect(key).toBe('k-1')
    expect(body).toEqual({ a: 1 })
  })

  it('clears the token and fires tongshe:unauthorized on 401', async () => {
    token.set('stale')
    server.use(
      http.get('*/api/me', () =>
        HttpResponse.json({ code: 0, msg: 'Please sign in again', errorCode: 'UNAUTHORIZED', data: null }, { status: 401 }),
      ),
    )
    const listener = vi.fn()
    window.addEventListener('tongshe:unauthorized', listener)
    await expect(apiFetch('/api/me')).rejects.toMatchObject({ status: 401, errorCode: 'UNAUTHORIZED' })
    window.removeEventListener('tongshe:unauthorized', listener)
    expect(token.get()).toBeNull()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('ignores a 401 for a token that is no longer current (password changed meanwhile)', async () => {
    token.set('old-token')
    server.use(
      http.get('*/api/me', () => {
        token.set('new-token') // the password change landed while this request was in flight
        return HttpResponse.json({ code: 0, msg: 'Please sign in again', errorCode: 'UNAUTHORIZED', data: null }, { status: 401 })
      }),
    )
    const listener = vi.fn()
    window.addEventListener('tongshe:unauthorized', listener)
    await expect(apiFetch('/api/me')).rejects.toMatchObject({ status: 401 })
    window.removeEventListener('tongshe:unauthorized', listener)
    expect(token.get()).toBe('new-token')
    expect(listener).not.toHaveBeenCalled()
  })

  it('maps network and non-JSON failures to ApiError NETWORK', async () => {
    server.use(
      http.get('*/api/net', () => HttpResponse.error()),
      http.get('*/api/html', () => new HttpResponse('<html>bad gateway</html>', { status: 502 })),
    )
    await expect(apiFetch('/api/net')).rejects.toMatchObject({ status: 0, errorCode: 'NETWORK' })
    await expect(apiFetch('/api/html')).rejects.toMatchObject({ errorCode: 'NETWORK' })
  })
})

describe('apiFetch edge cases', () => {
  it('does not clear the token or fire tongshe:unauthorized on 401 LOGIN_FAILED', async () => {
    token.set('keep-me')
    server.use(
      http.post('*/api/auth/login', () =>
        HttpResponse.json({ code: 0, msg: 'bad', errorCode: 'LOGIN_FAILED', data: null }, { status: 401 }),
      ),
    )
    const listener = vi.fn()
    window.addEventListener('tongshe:unauthorized', listener)
    await expect(apiFetch('/api/auth/login', { method: 'POST', body: {} })).rejects.toMatchObject({ errorCode: 'LOGIN_FAILED' })
    window.removeEventListener('tongshe:unauthorized', listener)
    expect(token.get()).toBe('keep-me')
    expect(listener).not.toHaveBeenCalled()
  })

  it('sends a FormData body without forcing a JSON Content-Type', async () => {
    const spy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ code: 1, msg: null, errorCode: null, data: null })))
    const form = new FormData()
    form.append('file', new Blob(['x']), 'a.png')
    await apiFetch('/api/upload', { method: 'POST', body: form })
    const init = spy.mock.calls[0][1] as RequestInit
    expect(init.body).toBe(form)
    expect(Object.keys(init.headers as Record<string, string>).map((h) => h.toLowerCase())).not.toContain('content-type')
    spy.mockRestore()
  })

  it('passwordChangeRequired_dispatchesEvent', async () => {
    server.use(
      http.get('*/api/anything', () =>
        HttpResponse.json({ code: 0, msg: 'Set a new password to continue', errorCode: 'PASSWORD_CHANGE_REQUIRED', data: null }, { status: 403 }),
      ),
    )
    const listener = vi.fn()
    window.addEventListener('tongshe:password-change-required', listener)
    await expect(apiFetch('/api/anything')).rejects.toMatchObject({ errorCode: 'PASSWORD_CHANGE_REQUIRED' })
    window.removeEventListener('tongshe:password-change-required', listener)
    expect(listener).toHaveBeenCalledTimes(1)
  })
})
