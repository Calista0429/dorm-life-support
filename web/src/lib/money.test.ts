import { describe, expect, it } from 'vitest'
import { formatMoney, normalizeAmountInput, sumAmounts } from './money'

describe('normalizeAmountInput', () => {
  it.each(['1e3', '12.', '.5', '0.00', '1,000', '1000000', '12.345', '-1', ''])('rejects %j', (raw) => {
    expect(normalizeAmountInput(raw)).toBeNull()
  })
  it('trims and pads to 2 decimals', () => {
    expect(normalizeAmountInput(' 12.50 ')).toBe('12.50')
    expect(normalizeAmountInput('7')).toBe('7.00')
    expect(normalizeAmountInput('0.5')).toBe('0.50')
    expect(normalizeAmountInput('999999.99')).toBe('999999.99')
  })
})

describe('formatMoney', () => {
  it('groups thousands and pads decimals', () => {
    expect(formatMoney('999999.99')).toBe('¥ 999,999.99')
    expect(formatMoney('1248.6')).toBe('¥ 1,248.60')
    expect(formatMoney('0')).toBe('¥ 0.00')
  })
})

describe('sumAmounts', () => {
  it('adds in integer cents', () => {
    expect(sumAmounts(['33.34', '33.33', '33.33'])).toBe('100.00')
    expect(sumAmounts(['0.1', '0.2'])).toBe('0.30')
    expect(sumAmounts([])).toBe('0.00')
  })
})
