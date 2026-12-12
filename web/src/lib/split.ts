import { fromCents, toCents } from './money'

function split(total: string, userIds: number[]) {
  if (userIds.length === 0) throw new Error('SHARE_TOO_SMALL')
  const cents = toCents(total)
  const n = BigInt(userIds.length)
  const base = cents / n
  const remainder = Number(cents % n)
  if (base < 1n) throw new Error('SHARE_TOO_SMALL')
  const sorted = [...userIds].sort((a, b) => a - b)
  return { base, remainder, sorted }
}

/** Equal split (R1): the lowest `remainder` userIds each get one extra cent. */
export function equalSplit(total: string, userIds: number[]): Record<number, string> {
  const { base, remainder, sorted } = split(total, userIds)
  const out: Record<number, string> = {}
  sorted.forEach((id, i) => {
    out[id] = fromCents(i < remainder ? base + 1n : base)
  })
  return out
}

/** The userIds that receive an extra cent: the lowest `remainder` ids, empty when the split is even. */
export function remainderRecipients(total: string, userIds: number[]): number[] {
  const { remainder, sorted } = split(total, userIds)
  return sorted.slice(0, remainder)
}

/** Copy from Figma node 16:685 for one recipient; several recipients get the same sentence with "each". */
export function remainderNote(names: string | string[]): string {
  const list = typeof names === 'string' ? [names] : names
  if (list.length === 1) return `Rounding adjustment of ¥0.01 assigned to ${list[0]}.`
  const joined = `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`
  return `Rounding adjustment of ¥0.01 each assigned to ${joined}.`
}
