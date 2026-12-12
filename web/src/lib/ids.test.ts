import { describe, expect, it } from 'vitest'
import { parseId } from './ids'

describe('parseId', () => {
  it('accepts a positive integer', () => expect(parseId('12')).toBe(12))
  it.each(['0', '-1', '1.5', 'abc', ''])('rejects %j', (raw) => expect(parseId(raw)).toBeNaN())
  it('rejects a missing param', () => expect(parseId(undefined)).toBeNaN())
})
