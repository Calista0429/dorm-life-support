import { formatMoney } from './money'

export type EventLike = {
  type: string
  actorName: string
  /** Present in feeds that span expenses; omit on a single expense's timeline. */
  expenseTitle?: string
  payload: Record<string, unknown>
}

const text = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined)
const money = (v: unknown) => {
  const s = text(v)
  if (!s) return undefined
  try {
    return formatMoney(s)
  } catch {
    return undefined
  }
}

/** One voice for every event list (Overview feed, expense timeline): a headline and a supporting line. */
export function eventText({ type, actorName: who, expenseTitle, payload: rawPayload }: EventLike): { title: string; detail: string } {
  const payload = rawPayload ?? {}
  const the = expenseTitle ? `the ${expenseTitle} expense` : 'this expense'
  const amount = money(payload.amount)
  const reason = `Reason: ${text(payload.reason) ?? 'none given'}`
  switch (type) {
    case 'CREATED':
      return {
        title: `${who} added ${the}`,
        detail: amount ? `Total ${amount}. Please confirm your share.` : 'Please confirm your share.',
      }
    case 'UPDATED': {
      // Events logged before the snapshot fields existed carry only {version, reconfirm}.
      const fromAmount = money(payload.fromAmount)
      const toAmount = money(payload.toAmount)
      const fromPayer = text(payload.fromPayerName)
      const toPayer = text(payload.toPayerName)
      const changes = [
        fromAmount && toAmount ? `Amount ${fromAmount} → ${toAmount}` : undefined,
        fromPayer && toPayer ? `Payer ${fromPayer} → ${toPayer}` : undefined,
      ].filter(Boolean)
      return {
        title: `${who} updated ${the}`,
        detail:
          payload.reconfirm !== true
            ? 'Details changed. Shares are unchanged.'
            : changes.length > 0
              ? `${changes.join(' · ')}. Please confirm your share again.`
              : 'The amount or members changed. Please confirm your share again.',
      }
    }
    case 'CONFIRMED':
      return {
        title: `${who} confirmed their share`,
        detail: expenseTitle ? `On the ${expenseTitle} expense.` : 'Their share is approved.',
      }
    case 'DISPUTED':
      return { title: `${who} raised a concern`, detail: reason }
    case 'PAYMENT_SUBMITTED':
      return {
        title: `${who} recorded a payment`,
        detail: amount ? `${amount} sent. Waiting for the payee to verify.` : 'Waiting for the payee to verify.',
      }
    case 'PAYMENT_VERIFIED':
      return {
        title: `${who} verified a payment`,
        detail: amount ? `${amount} received and settled.` : 'Received and settled.',
      }
    case 'PAYMENT_REJECTED':
      return { title: `${who} could not verify a payment`, detail: reason }
    case 'VOIDED':
      return { title: `${who} voided ${the}`, detail: reason }
    default:
      return { title: `${who} updated an expense`, detail: expenseTitle ?? '' }
  }
}
