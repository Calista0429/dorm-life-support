import { describe, expect, it } from 'vitest'
import { registerSchema } from './registerSchema'

const valid = { name: 'Wei', account: 'wei01', password: 'password123', confirm: 'password123' }
const messages = (v: object) => {
  const r = registerSchema.safeParse(v)
  return r.success ? [] : r.error.issues.map((i) => i.message)
}

describe('registerSchema password', () => {
  it('accepts 8 to 64 characters', () => {
    expect(registerSchema.safeParse(valid).success).toBe(true)
  })
  it('rejects fewer than 8 and more than 64 characters', () => {
    expect(messages({ ...valid, password: '1234567', confirm: '1234567' })).toContain('Use 8 to 64 characters')
    const long = 'a'.repeat(65)
    expect(messages({ ...valid, password: long, confirm: long })).toContain('Use 8 to 64 characters')
  })
  it('rejects more than 72 UTF-8 bytes even when under 64 characters', () => {
    const cjk = '密'.repeat(25) // 75 bytes
    expect(messages({ ...valid, password: cjk, confirm: cjk })).toContain('Use at most 72 bytes; try a shorter password')
  })
  it('accepts exactly 72 bytes', () => {
    const cjk = '密'.repeat(24)
    expect(registerSchema.safeParse({ ...valid, password: cjk, confirm: cjk }).success).toBe(true)
  })
})
