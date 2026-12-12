import { describe, expect, it } from 'vitest'
import { longDate, monthLabel, shortDate, time } from './dates'

describe('dates', () => {
  it('formats in the given timezone across the month boundary', () => {
    expect(longDate('2026-11-30T16:30:00Z', 'Asia/Shanghai')).toBe('Tuesday, Dec 1')
    expect(time('2026-12-10T02:32:00Z', 'Asia/Shanghai')).toBe('10:32')
  })
  it('formats calendar dates without timezone shifting', () => {
    expect(shortDate('2026-12-10')).toBe('Dec 10')
    expect(monthLabel('2026-12')).toBe('December 2026')
  })
})
