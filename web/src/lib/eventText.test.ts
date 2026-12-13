import { describe, expect, it } from 'vitest'
import type { EventType } from '../api/types'
import { eventText } from './eventText'

const ev = (type: EventType, payload: Record<string, unknown> = {}, expenseTitle?: string, awaitingConfirm = true) =>
  eventText({ type, actorName: 'Zhou Yu', expenseTitle, payload, awaitingConfirm })

describe('eventText', () => {
  it('CREATED names the expense and the total', () => {
    expect(ev('CREATED', { amount: '248.60' }, 'Electricity')).toEqual({
      title: 'Zhou Yu added the Electricity expense',
      detail: 'Total ¥ 248.60. Please confirm your share.',
    })
  })

  it('CREATED without an expense title (detail timeline) says "this expense"', () => {
    expect(ev('CREATED', { amount: '248.60' }).title).toBe('Zhou Yu added this expense')
  })

  it('CREATED tolerates a missing amount', () => {
    expect(ev('CREATED').detail).toBe('Please confirm your share.')
  })

  it('CREATED asks for confirmation only while awaitingConfirm is true', () => {
    expect(ev('CREATED', { amount: '248.60' }, 'Electricity', false).detail).toBe('Total ¥ 248.60.')
    expect(eventText({ type: 'CREATED', actorName: 'Zhou Yu', payload: { amount: '248.60' } }).detail).toBe('Total ¥ 248.60.')
    expect(ev('CREATED', {}, undefined, false).detail).toBe('')
  })

  it('CREATED with itemCount reads as a purchase', () => {
    expect(ev('CREATED', { amount: '90.00', itemCount: 3 }, 'Groceries')).toEqual({
      title: 'Zhou Yu recorded a purchase',
      detail: 'Groceries · 3 items',
    })
    expect(ev('CREATED', { itemCount: 1 }, 'Soap').detail).toBe('Soap · 1 item')
    expect(ev('CREATED', { itemCount: 2 }).detail).toBe('2 items')
  })

  it('REPAIR_UPDATE shows the note, or the title and new status', () => {
    const r = (payload: Record<string, unknown>) => eventText({ type: 'REPAIR_UPDATE', actorName: 'Zhou Yu', repairTitle: 'Leaky tap', payload })
    expect(r({ fromStatus: 'ACCEPTED', toStatus: 'IN_PROGRESS', note: 'Plumber coming Friday' })).toEqual({
      title: 'Repair progress updated',
      detail: 'Plumber coming Friday',
    })
    expect(r({ fromStatus: 'REVIEW', toStatus: 'DONE', note: null }).detail).toBe('Leaky tap · Completed')
    expect(r({ fromStatus: null, toStatus: 'SUBMITTED' }).detail).toBe('Leaky tap · Submitted')
    expect(r({ fromStatus: null, toStatus: null, note: null }).detail).toBe('Leaky tap')
  })

  it('UPDATED distinguishes re-confirmation from an in-place edit', () => {
    expect(ev('UPDATED', { reconfirm: true }, 'Water')).toEqual({
      title: 'Zhou Yu updated the Water expense',
      detail: 'The amount or members changed. Please confirm your share again.',
    })
    expect(ev('UPDATED', { reconfirm: false }).detail).toBe('Details changed. Shares are unchanged.')
  })

  it('UPDATED shows the old and new amount and payer when the log kept them', () => {
    expect(ev('UPDATED', { reconfirm: true, fromAmount: '100.00', toAmount: '120.00' }).detail).toBe('Amount ¥ 100.00 → ¥ 120.00. Please confirm your share again.')
    expect(ev('UPDATED', { reconfirm: true, fromAmount: '120.00', toAmount: '150.00' }, undefined, false).detail).toBe('Amount ¥ 120.00 → ¥ 150.00.')
    expect(ev('UPDATED', { reconfirm: true }, undefined, false).detail).toBe('The amount or members changed.')
    expect(ev('UPDATED', { reconfirm: true, fromPayerName: 'Zhou Yu', toPayerName: 'Lin Xiao' }).detail).toBe('Payer Zhou Yu → Lin Xiao. Please confirm your share again.')
    expect(
      ev('UPDATED', { reconfirm: true, fromAmount: '100.00', toAmount: '120.00', fromPayerName: 'Zhou Yu', toPayerName: 'Lin Xiao' }).detail,
    ).toBe('Amount ¥ 100.00 → ¥ 120.00 · Payer Zhou Yu → Lin Xiao. Please confirm your share again.')
  })

  it('UPDATED falls back to the generic text for events logged before the snapshot fields existed', () => {
    expect(ev('UPDATED', { version: 2, reconfirm: true }).detail).toBe('The amount or members changed. Please confirm your share again.')
  })

  it('CONFIRMED', () => {
    expect(ev('CONFIRMED').title).toBe('Zhou Yu confirmed their share')
    expect(ev('CONFIRMED', {}, 'Water').detail).toBe('On the Water expense.')
    expect(ev('CONFIRMED').detail).toBe('Their share is approved.')
  })

  it('DISPUTED carries the reason', () => {
    expect(ev('DISPUTED', { reason: 'Wrong meter reading' })).toEqual({
      title: 'Zhou Yu raised a concern',
      detail: 'Reason: Wrong meter reading',
    })
  })

  it('PAYMENT_SUBMITTED carries the amount', () => {
    expect(ev('PAYMENT_SUBMITTED', { amount: '62.15' })).toEqual({
      title: 'Zhou Yu recorded a payment',
      detail: '¥ 62.15 sent. Waiting for the payee to verify.',
    })
  })

  it('PAYMENT_VERIFIED', () => {
    expect(ev('PAYMENT_VERIFIED', { amount: '62.15' })).toEqual({
      title: 'Zhou Yu verified a payment',
      detail: '¥ 62.15 received and settled.',
    })
  })

  it('PAYMENT_REJECTED carries the reason', () => {
    expect(ev('PAYMENT_REJECTED', { reason: 'Nothing received' })).toEqual({
      title: 'Zhou Yu could not verify a payment',
      detail: 'Reason: Nothing received',
    })
  })

  it('VOIDED carries the reason', () => {
    expect(ev('VOIDED', { reason: 'Duplicate entry' }, 'Water')).toEqual({
      title: 'Zhou Yu voided the Water expense',
      detail: 'Reason: Duplicate entry',
    })
  })

  it('falls back for an unknown type', () => {
    expect(eventText({ type: 'SOMETHING_NEW', actorName: 'Zhou Yu', payload: {} }).title).toBe('Zhou Yu updated an expense')
  })

  it('tolerates a null or undefined payload', () => {
    for (const payload of [null, undefined] as unknown as Record<string, unknown>[]) {
      expect(eventText({ type: 'CREATED', actorName: 'Zhou Yu', payload, awaitingConfirm: true }).detail).toBe('Please confirm your share.')
      expect(eventText({ type: 'DISPUTED', actorName: 'Zhou Yu', payload }).detail).toBe('Reason: none given')
    }
  })
})
