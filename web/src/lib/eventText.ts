import type { RepairStatus } from '../api/types'
import { formatMoney } from './money'
import { STATUS_LABEL } from './repairLabels'

export type EventLike = {
  type: string
  actorName: string
  /** Present in feeds that span expenses; omit on a single expense's timeline. */
  expenseTitle?: string | null
  /** Set on `REPAIR_UPDATE` rows. */
  repairTitle?: string | null
  /**
   * Whether the viewer is still being asked to confirm their share. The caller knows (overview: the expense is in `toConfirm`;
   * detail: `allConfirmed` is false); this module fetches nothing. Absent means no.
   */
  awaitingConfirm?: boolean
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
export function eventText({ type, actorName: who, expenseTitle: rawTitle, repairTitle, awaitingConfirm, payload: rawPayload }: EventLike): { title: string; detail: string } {
  const payload = rawPayload ?? {}
  const expenseTitle = rawTitle ?? undefined
  const ask = ' Please confirm your share'
  const the = expenseTitle ? `the ${expenseTitle} expense` : 'this expense'
  const amount = money(payload.amount)
  const reason = `Reason: ${text(payload.reason) ?? 'none given'}`
  switch (type) {
    case 'CREATED': {
      const itemCount = typeof payload.itemCount === 'number' && payload.itemCount > 0 ? payload.itemCount : undefined
      if (itemCount !== undefined) {
        const items = `${itemCount} ${itemCount === 1 ? 'item' : 'items'}`
        return { title: `${who} recorded a purchase`, detail: expenseTitle ? `${expenseTitle} · ${items}` : items }
      }
      const total = amount ? `Total ${amount}.` : ''
      return {
        title: `${who} added ${the}`,
        detail: awaitingConfirm ? `${total}${ask}.`.trim() : total,
      }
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
      const summary = changes.length > 0 ? `${changes.join(' · ')}.` : 'The amount or members changed.'
      return {
        title: `${who} updated ${the}`,
        detail:
          payload.reconfirm !== true ? 'Details changed. Shares are unchanged.' : awaitingConfirm ? `${summary}${ask} again.` : summary,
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
    case 'REPAIR_UPDATE': {
      const toStatus = text(payload.toStatus)
      const status = toStatus ? STATUS_LABEL[toStatus as RepairStatus] : undefined
      const fallback = [repairTitle, status].filter(Boolean).join(' · ')
      return { title: 'Repair progress updated', detail: text(payload.note) ?? fallback }
    }
    default:
      return { title: `${who} updated an expense`, detail: expenseTitle ?? '' }
  }
}
