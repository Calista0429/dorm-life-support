import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { equalSplit, remainderRecipient } from './split'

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

describe('remainderRecipient', () => {
  it('returns the lowest userId when remainder is exactly 1', () => {
    expect(remainderRecipient('100.00', [3, 1, 2])).toBe(1)
  })
  it('returns null when remainder is 0 or more than 1', () => {
    expect(remainderRecipient('248.60', [1, 2, 3, 4])).toBeNull()
    expect(remainderRecipient('0.05', [3, 1, 2])).toBeNull()
  })
})
