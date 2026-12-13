import { describe, expect, it } from 'vitest'
import { sumItems } from './items'

describe('sumItems', () => {
  it('sums in cents without float drift', () => {
    expect(sumItems([{ amount: '33.33' }, { amount: '33.33' }, { amount: '33.34' }])).toBe('100.00')
    expect(sumItems([{ amount: '0.10' }, { amount: '0.20' }])).toBe('0.30')
  })
  it('normalises short inputs', () => {
    expect(sumItems([{ amount: '1.5' }, { amount: '2' }])).toBe('3.50')
  })
  it('returns null when any amount is invalid', () => {
    expect(sumItems([{ amount: '1.00' }, { amount: 'abc' }])).toBeNull()
    expect(sumItems([{ amount: '' }])).toBeNull()
    expect(sumItems([{ amount: '0' }])).toBeNull()
  })
})
