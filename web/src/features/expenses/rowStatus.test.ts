import { describe, expect, it } from 'vitest'
import { rowStatus } from './rowStatus'

const base = { status: 'ACTIVE', paymentState: 'UNPAID', allConfirmed: true, confirmedCount: 4, participantCount: 4 } as const

describe('rowStatus', () => {
  it('SETTLED wins over everything but void', () => {
    expect(rowStatus({ ...base, paymentState: 'SETTLED' })).toEqual({ label: 'Settled', tone: 'green' })
    expect(rowStatus({ ...base, paymentState: 'SETTLED', allConfirmed: false, confirmedCount: 3 }).label).toBe('Settled')
  })
  it('unconfirmed shows k/n in amber', () => {
    expect(rowStatus({ ...base, allConfirmed: false, confirmedCount: 2 })).toEqual({ label: '2/4 confirmed', tone: 'amber' })
  })
  it('all confirmed, nothing paid', () => {
    expect(rowStatus(base)).toEqual({ label: 'All confirmed', tone: 'green' })
  })
  it('all confirmed, partly paid', () => {
    expect(rowStatus({ ...base, paymentState: 'PARTIAL' })).toEqual({ label: 'Partly paid', tone: 'blue' })
  })
  it('void is a gray Voided badge', () => {
    expect(rowStatus({ ...base, status: 'VOID', paymentState: 'SETTLED' })).toEqual({ label: 'Voided', tone: 'gray' })
  })
})
