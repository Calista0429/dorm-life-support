import { fromCents, normalizeAmountInput, toCents } from './money'

/**
 * Sum of item amounts in integer cents, as a 2-decimal string.
 * Returns null when any amount is not a valid money input.
 */
export function sumItems(items: { amount: string }[]): string | null {
  let cents = 0n
  for (const item of items) {
    const n = normalizeAmountInput(item.amount)
    if (n === null) return null
    cents += toCents(n)
  }
  return fromCents(cents)
}
