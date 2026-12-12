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

/** The userId that receives the single extra cent, only when the remainder is exactly 1. */
export function remainderRecipient(total: string, userIds: number[]): number | null {
  const { remainder, sorted } = split(total, userIds)
  return remainder === 1 ? sorted[0] : null
}

/** Copy from Figma node 16:685. */
export function remainderNote(name: string): string {
  return `Rounding adjustment of ¥0.01 assigned to ${name}.`
}
