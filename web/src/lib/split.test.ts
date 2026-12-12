import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { equalSplit, remainderNote, remainderRecipients } from './split'

type Case = { total: string; userIds: number[]; expected?: Record<string, string>; error?: string }
const cases: Case[] = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../../shared/split-cases.json'), 'utf8'),
)

describe('equalSplit shared vectors', () => {
  it.each(cases.map((c, i) => [i, c] as const))('case %i', (_i, c) => {
    if (c.error) {
      expect(() => equalSplit(c.total, c.userIds)).toThrow(c.error)
    } else {
      expect(equalSplit(c.total, c.userIds)).toEqual(
        Object.fromEntries(Object.entries(c.expected!).map(([k, v]) => [Number(k), v])),
      )
    }
  })
})

describe('remainderRecipients', () => {
  it('returns the lowest userId when the remainder is exactly 1', () => {
    expect(remainderRecipients('100.00', [3, 1, 2])).toEqual([1])
  })
  it('returns every recipient of an extra cent, lowest userIds first', () => {
    expect(remainderRecipients('100.02', [4, 3, 2, 1])).toEqual([1, 2])
    expect(remainderRecipients('0.05', [3, 1, 2])).toEqual([1, 2])
  })
  it('returns nothing when the split is even', () => {
    expect(remainderRecipients('248.60', [1, 2, 3, 4])).toEqual([])
  })
})

describe('remainderNote', () => {
  it('keeps the single-recipient copy from Figma byte for byte', () => {
    expect(remainderNote('Lin Xiao')).toBe('Rounding adjustment of ¥0.01 assigned to Lin Xiao.')
    expect(remainderNote(['Lin Xiao'])).toBe('Rounding adjustment of ¥0.01 assigned to Lin Xiao.')
  })
  it('lists several recipients', () => {
    expect(remainderNote(['Lin Xiao', 'Zhou Yu'])).toBe('Rounding adjustment of ¥0.01 each assigned to Lin Xiao and Zhou Yu.')
    expect(remainderNote(['A', 'B', 'C'])).toBe('Rounding adjustment of ¥0.01 each assigned to A, B and C.')
  })
})
