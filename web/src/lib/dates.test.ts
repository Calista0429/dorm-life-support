import { describe, expect, it } from 'vitest'
import { eventStamp, longDate, monthLabel, shortDate, time, todayIn } from './dates'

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

describe('activityStamp / dayPart', () => {
  const now = new Date('2026-12-10T01:00:00Z') // Thursday 09:00 in Shanghai
  it('today -> time, yesterday -> "Yesterday", older -> short date, all in the zone', async () => {
    const { activityStamp } = await import('./dates')
    expect(activityStamp('2026-12-10T02:32:00Z', 'Asia/Shanghai', now)).toBe('10:32')
    expect(activityStamp('2026-12-09T02:00:00Z', 'Asia/Shanghai', now)).toBe('Yesterday')
    expect(activityStamp('2026-12-07T02:00:00Z', 'Asia/Shanghai', now)).toBe('Dec 7')
    // 2026-12-09T17:00Z is already Dec 10 01:00 in Shanghai: today, not yesterday
    expect(activityStamp('2026-12-09T17:00:00Z', 'Asia/Shanghai', now)).toBe('01:00')
  })
  it('greeting hour comes from the zone', async () => {
    const { greetingFor } = await import('./dates')
    expect(greetingFor('Asia/Shanghai', now)).toBe('Good morning')
    expect(greetingFor('Asia/Shanghai', new Date('2026-12-10T05:00:00Z'))).toBe('Good afternoon')
    expect(greetingFor('Asia/Shanghai', new Date('2026-12-10T10:00:00Z'))).toBe('Good evening')
    expect(greetingFor('Asia/Shanghai', new Date('2026-12-09T20:00:00Z'))).toBe('Good morning') // 04:00 local
    expect(greetingFor('UTC', new Date('2026-12-10T12:00:00Z'))).toBe('Good afternoon')
  })
})

describe('todayIn', () => {
  it('uses the calendar date in the given timezone', () => {
    const now = new Date('2026-12-09T16:30:00Z')
    expect(todayIn('Asia/Shanghai', now)).toBe('2026-12-10')
    expect(todayIn('UTC', now)).toBe('2026-12-09')
  })
})

describe('eventStamp', () => {
  const now = new Date('2026-12-10T02:00:00Z')
  it('formats MM/DD HH:mm in the zone', () => {
    expect(eventStamp('2026-12-10T01:00:00Z', 'Asia/Shanghai', now)).toBe('12/10 09:00')
    expect(eventStamp('2026-12-09T17:00:00Z', 'Asia/Shanghai', now)).toBe('12/10 01:00')
  })
  it('says Just now within a minute', () => {
    expect(eventStamp('2026-12-10T01:59:30Z', 'Asia/Shanghai', now)).toBe('Just now')
  })
})
