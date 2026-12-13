import { describe, expect, it } from 'vitest'
import { validateExpense, type ExpenseFormValues, type ValidationContext } from './expenseSchema'

const ctx: ValidationContext = { today: '2026-12-10', activeIds: [1, 2, 3, 4], leftNames: {}, loaded: null, lockAmounts: false }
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
  items: [],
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

  it('requires at least one participant, all of them active', () => {
    expect(errorsOf({ participantIds: [] }).participants).toBeDefined()
    expect(errorsOf({ participantIds: [1, 9] }).participants).toBeDefined()
  })

  describe('members who left (R-15)', () => {
    const leftCtx: ValidationContext = { ...ctx, leftNames: { 9: 'Wu Qi' }, loaded: { ...base, payerId: 9, participantIds: [1, 9] } }
    const loaded = leftCtx.loaded!
    const MSG = 'Wu Qi has left the room. Choose an active payer or remove them before changing the amount or split.'

    it('allows a left payer and left participant while the re-confirm fields are unchanged (title-only edit)', () => {
      const r = validateExpense({ ...loaded, title: 'New title', amount: '100' }, leftCtx)
      expect(r.errors).toEqual({})
      expect(r.dto?.payerId).toBe(9)
    })

    it('blocks a left payer once the amount changes', () => {
      expect(errorsOf({ ...loaded, amount: '120.00' }, leftCtx).payerId).toBe(MSG)
    })

    it('blocks a left participant once the amount changes, but not after removing them', () => {
      const changed = { ...loaded, payerId: 1, amount: '120.00' }
      expect(errorsOf(changed, { ...leftCtx, loaded: { ...loaded, payerId: 1 } }).participants).toBe(MSG)
      expect(errorsOf({ ...changed, participantIds: [1, 2] }, { ...leftCtx, loaded: { ...loaded, payerId: 1 } }).participants).toBeUndefined()
    })

    it('treats a different split method or participant set as a change', () => {
      expect(errorsOf({ ...loaded, splitMethod: 'CUSTOM', shares: { 1: '50.00', 9: '50.00' } }, leftCtx).payerId).toBe(MSG)
      expect(errorsOf({ ...loaded, participantIds: [1, 2, 9] }, leftCtx).payerId).toBe(MSG)
    })

    it('compares the amount by cents, not text', () => {
      expect(errorsOf({ ...loaded, amount: '100' }, leftCtx).payerId).toBeUndefined()
    })

    it('itemsChangeTotal_withLeftParticipant_isBlocked', () => {
      const withItems = {
        ...loaded,
        payerId: 1,
        amount: '104.00',
        items: [
          { name: 'Soap', quantity: '', amount: '60.00' },
          { name: 'Paper', quantity: '', amount: '44.00' },
        ],
      }
      const leftWithItems = { ...leftCtx, loaded: withItems }
      const changedTotal = {
        ...withItems,
        items: [
          { name: 'Soap', quantity: '', amount: '60.00' },
          { name: 'Paper', quantity: '', amount: '50.00' },
        ],
      }
      expect(errorsOf(changedTotal, leftWithItems).participants).toBe(MSG)
    })

    it('itemsRenamed_sameTotal_withLeftParticipant_allowed', () => {
      const withItems = {
        ...loaded,
        payerId: 1,
        amount: '104.00',
        items: [
          { name: 'Soap', quantity: '', amount: '60.00' },
          { name: 'Paper', quantity: '', amount: '44.00' },
        ],
      }
      const renamed = {
        ...withItems,
        items: [
          { name: 'Detergent', quantity: '', amount: '60.00' },
          { name: 'Tissue', quantity: '', amount: '44.00' },
        ],
      }
      expect(errorsOf(renamed, { ...leftCtx, loaded: withItems })).toEqual({})
    })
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

describe('items validation', () => {
  const ctx = { today: '2026-12-13', activeIds: [1, 2], leftNames: {}, loaded: null, lockAmounts: false }
  const base: ExpenseFormValues = {
    title: 'Supplies', amount: '', category: 'SUPPLIES', payerId: 1, occurredOn: '2026-12-01', note: '', attachment: null,
    splitMethod: 'EQUAL', participantIds: [1, 2], shares: {}, items: [],
  }
  const row = (o: Partial<ExpenseFormValues['items'][number]> = {}) => ({ name: 'Soap', quantity: '', amount: '5.00', ...o })

  it('derives the total from the items and sends them', () => {
    const r = validateExpense({ ...base, items: [row(), row({ name: ' Paper ', quantity: ' 2 packs ', amount: '7.5' })] }, ctx)
    expect(r.errors).toEqual({})
    expect(r.dto?.amount).toBe('12.50')
    expect(r.dto?.items).toEqual([{ name: 'Soap', amount: '5.00' }, { name: 'Paper', quantity: '2 packs', amount: '7.50' }])
  })
  it('requires a name of at most 40 characters', () => {
    expect(validateExpense({ ...base, items: [row({ name: ' ' })] }, ctx).errors.items).toBeTruthy()
    expect(validateExpense({ ...base, items: [row({ name: 'x'.repeat(41) })] }, ctx).errors.items).toBeTruthy()
    expect(validateExpense({ ...base, items: [row({ name: 'x'.repeat(40) })] }, ctx).errors.items).toBeUndefined()
  })
  it('limits quantity to 20 characters', () => {
    expect(validateExpense({ ...base, items: [row({ quantity: 'x'.repeat(21) })] }, ctx).errors.items).toBeTruthy()
    expect(validateExpense({ ...base, items: [row({ quantity: 'x'.repeat(20) })] }, ctx).errors.items).toBeUndefined()
  })
  it('uses the money rule for amounts', () => {
    for (const amount of ['', '0', '1.234', '1000000', 'x'])
      expect(validateExpense({ ...base, items: [row({ amount })] }, ctx).errors.items).toBeTruthy()
  })
  it('allows at most 20 rows', () => {
    expect(validateExpense({ ...base, items: Array.from({ length: 21 }, () => row({ amount: '1.00' })) }, ctx).errors.items).toBe('At most 20 items.')
    expect(validateExpense({ ...base, items: Array.from({ length: 20 }, () => row({ amount: '1.00' })) }, ctx).errors.items).toBeUndefined()
  })
  it('when amounts are locked, the items must still add up to the loaded total', () => {
    const r = validateExpense({ ...base, amount: '10.00', items: [row({ amount: '9.99' })] }, { ...ctx, lockAmounts: true })
    expect(r.errors.items).toBe('Items add up to ¥ 9.99, total is ¥ 10.00 (¥ 0.01 short).')
  })
})
