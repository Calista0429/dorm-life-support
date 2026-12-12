import { afterEach, describe, expect, it, vi } from 'vitest'
import { newUuid } from './uuid'

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

afterEach(() => vi.unstubAllGlobals())

describe('newUuid', () => {
  it('uses crypto.randomUUID when it exists', () => {
    vi.stubGlobal('crypto', { randomUUID: () => '11111111-2222-4333-8444-555555555555', getRandomValues: () => { throw new Error('unused') } })
    expect(newUuid()).toBe('11111111-2222-4333-8444-555555555555')
  })

  it('builds an RFC 4122 v4 UUID from getRandomValues when randomUUID is missing (insecure context)', () => {
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => { a.fill(0xff); return a } })
    const id = newUuid()
    expect(id).toMatch(V4)
    expect(id).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff') // version nibble forced to 4, variant bits to 10
  })

  it('sets the version and variant bits whatever the random bytes are', () => {
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => { a.fill(0); return a } })
    expect(newUuid()).toBe('00000000-0000-4000-8000-000000000000')
    vi.stubGlobal('crypto', { getRandomValues: (a: Uint8Array) => { a.forEach((_, i) => (a[i] = i * 17)); return a } })
    expect(newUuid()).toMatch(V4)
  })

  it('differs between calls with the real crypto', () => {
    expect(newUuid()).not.toBe(newUuid())
    expect(newUuid()).toMatch(V4)
  })
})
