import { describe, expect, it } from 'vitest'
import { validateExpense, type ExpenseFormValues, type ValidationContext } from './expenseSchema'

const ctx: ValidationContext = { today: '2026-12-10', activeIds: [1, 2, 3, 4], extraAllowedIds: [], lockAmounts: false }
const base: ExpenseFormValues = {
  title: 'Dish soap',
  amount: '100.00',
  category: 'SUPPLIES',
  payerId: 1,
  occurredOn: '2026-12-10',
  note: '',
  attachment: null,
  splitMethod: 'EQUAL',
  participantIds: [1, 2, 3],
  shares: {},
}
const errorsOf = (over: Partial<ExpenseFormValues>, c = ctx) => validateExpense({ ...base, ...over }, c).errors

describe('validateExpense', () => {
  it('builds the DTO for a valid equal split, trimming text and omitting an empty note', () => {
    const r = validateExpense({ ...base, title: '  Dish soap ', amount: ' 100 ' }, ctx)
    expect(r.errors).toEqual({})
    expect(r.dto).toEqual({
      title: 'Dish soap',
      amount: '100.00',
      category: 'SUPPLIES',
      payerId: 1,
      occurredOn: '2026-12-10',
      splitMethod: 'EQUAL',
      participants: [{ userId: 1 }, { userId: 2 }, { userId: 3 }],
    })
  })

  it('validates the title: 1 to 40 characters after trimming', () => {
    expect(errorsOf({ title: '   ' }).title).toBeDefined()
    expect(errorsOf({ title: 'x'.repeat(41) }).title).toBeDefined()
    expect(errorsOf({ title: 'x'.repeat(40) }).title).toBeUndefined()
  })

  it('limits the note to 200 characters', () => {
    expect(errorsOf({ note: 'n'.repeat(201) }).note).toBeDefined()
    expect(errorsOf({ note: 'n'.repeat(200) }).note).toBeUndefined()
  })

  it.each(['', '0', '0.00', '1e3', '12.', '.5', '1,000', '1000000', 'abc'])('rejects the amount %j', (amount) => {
    expect(errorsOf({ amount }).amount).toBeDefined()
  })
  it.each(['0.01', '999999.99', ' 12.50 ', '7'])('accepts the amount %j', (amount) => {
    expect(errorsOf({ amount }).amount).toBeUndefined()
  })

  it('requires a category and an active payer', () => {
    expect(errorsOf({ category: '' }).category).toBeDefined()
    expect(errorsOf({ payerId: null }).payerId).toBeDefined()
    expect(errorsOf({ payerId: 99 }).payerId).toBeDefined()
  })

  it('does not allow a date after today in the room timezone, but allows today and earlier', () => {
    expect(errorsOf({ occurredOn: '2026-12-11' }).occurredOn).toBeDefined()
    expect(errorsOf({ occurredOn: '2026-12-10' }).occurredOn).toBeUndefined()
    expect(errorsOf({ occurredOn: '2026-12-09' }).occurredOn).toBeUndefined()
    expect(errorsOf({ occurredOn: '' }).occurredOn).toBeDefined()
    expect(errorsOf({ occurredOn: '2026-02-30' }).occurredOn).toBeDefined()
    expect(errorsOf({ occurredOn: '12/10/2026' }).occurredOn).toBeDefined()
  })

  it('requires at least one participant, all of them active (or a listed leaver)', () => {
    expect(errorsOf({ participantIds: [] }).participants).toBeDefined()
    expect(errorsOf({ participantIds: [1, 9] }).participants).toBeDefined()
    expect(errorsOf({ participantIds: [1, 9] }, { ...ctx, extraAllowedIds: [9] }).participants).toBeUndefined()
  })

  it('custom split: every share at least 0.01 and the sum equals the total', () => {
    const custom = { splitMethod: 'CUSTOM' as const, participantIds: [1, 2, 3] }
    const ok = validateExpense({ ...base, ...custom, shares: { 1: '50.00', 2: '30.00', 3: '20.00' } }, ctx)
    expect(ok.errors).toEqual({})
    expect(ok.dto?.participants).toEqual([
      { userId: 1, amount: '50.00' },
      { userId: 2, amount: '30.00' },
      { userId: 3, amount: '20.00' },
    ])
    expect(errorsOf({ ...custom, shares: { 1: '33.33', 2: '33.33', 3: '33.33' } }).shares).toContain('(¥ 0.01 short)')
    expect(errorsOf({ ...custom, shares: { 1: '99.99', 2: '0.01', 3: '0' } }).shares).toBeDefined()
    expect(errorsOf({ ...custom, shares: { 1: '50', 2: '', 3: '50' } }).shares).toBeDefined()
  })

  it('skips the re-confirm fields when amounts are locked', () => {
    const r = validateExpense({ ...base, amount: '', payerId: null, participantIds: [] }, { ...ctx, lockAmounts: true })
    expect(r.errors).toEqual({})
  })
})
