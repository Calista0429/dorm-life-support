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

  it('maps network and non-JSON failures to ApiError NETWORK', async () => {
    server.use(
      http.get('*/api/net', () => HttpResponse.error()),
      http.get('*/api/html', () => new HttpResponse('<html>bad gateway</html>', { status: 502 })),
    )
    await expect(apiFetch('/api/net')).rejects.toMatchObject({ status: 0, errorCode: 'NETWORK' })
    await expect(apiFetch('/api/html')).rejects.toMatchObject({ errorCode: 'NETWORK' })
  })
})
