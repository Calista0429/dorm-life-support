// Money is handled as integer cents (BigInt). Never use floating point for amounts.

const INPUT_RE = /^(0|[1-9]\d{0,5})(\.\d{1,2})?$/
const STRING_RE = /^(-)?(\d+)(?:\.(\d{1,2}))?$/

/** Parse a decimal string with up to 2 decimals into integer cents. Throws on malformed input. */
export function toCents(amount: string): bigint {
  const m = STRING_RE.exec(amount.trim())
  if (!m) throw new Error(`Invalid amount: ${amount}`)
  const cents = BigInt(m[2]) * 100n + BigInt((m[3] ?? '').padEnd(2, '0') || '0')
  return m[1] ? -cents : cents
}

/** Render integer cents as a plain 2-decimal string, e.g. 12345n -> "123.45". */
export function fromCents(cents: bigint): string {
  const neg = cents < 0n
  const abs = neg ? -cents : cents
  const whole = abs / 100n
  const frac = (abs % 100n).toString().padStart(2, '0')
  return `${neg ? '-' : ''}${whole}.${frac}`
}

/** "1248.6" -> "¥ 1,248.60" */
export function formatMoney(amount: string): string {
  const plain = fromCents(toCents(amount))
  const neg = plain.startsWith('-')
  const [whole, frac] = (neg ? plain.slice(1) : plain).split('.')
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return `${neg ? '-' : ''}¥ ${grouped}.${frac}`
}

/**
 * Validate typed input with exactly the backend rule (after trimming) and `> 0`.
 * Returns a 2-decimal string, or null when invalid.
 */
export function normalizeAmountInput(raw: string): string | null {
  const s = raw.trim()
  if (!INPUT_RE.test(s)) return null
  const cents = toCents(s)
  return cents > 0n ? fromCents(cents) : null
}

export function sumAmounts(amounts: string[]): string {
  return fromCents(amounts.reduce((acc, a) => acc + toCents(a), 0n))
}
