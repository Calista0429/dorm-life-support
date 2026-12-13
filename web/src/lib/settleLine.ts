import type { PaymentState } from '../api/types'

/** "All settled" or "2/4 settled": shared by purchase cards and a repair's linked expenses. */
export function settleLine(e: { paymentState: PaymentState; settledCount: number; participantCount: number }): string {
  return e.paymentState === 'SETTLED' ? 'All settled' : `${e.settledCount}/${e.participantCount} settled`
}
