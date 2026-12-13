import type { ItemVO } from '../../api/types'
import { formatMoney } from '../../lib/money'

const cols = 'grid grid-cols-[minmax(0,1fr)_110px_110px] pl-5 pr-5'
const head = 'text-xs leading-[18px] font-medium text-muted'

/** Purchase breakdown (Figma 16:1709 without the Unit price column): item lines and the total paid. */
export function PurchaseBreakdown({ items, total }: { items: ItemVO[]; total: string }) {
  return (
    <section aria-labelledby="purchase-breakdown" className="mt-[25px]">
      <div className="mx-[23px] h-px bg-line" />
      <h2 id="purchase-breakdown" className="px-[23px] pt-[21px] text-[19px] leading-[29px] font-bold text-ink">
        Purchase breakdown
      </h2>
      <div role="table" aria-label="Purchase breakdown" className="mx-[7px] mt-5">
        <div role="row" className={`${cols} h-[46px] items-center rounded-input bg-table`}>
          <span role="columnheader" className={head}>Item</span>
          <span role="columnheader" className={head}>Qty</span>
          <span role="columnheader" className={head}>Paid</span>
        </div>
        {items.map((i) => (
          <div key={i.id} role="row" className={`${cols} relative min-h-[65px] items-center py-4 after:absolute after:inset-x-4 after:bottom-0 after:h-px after:bg-line`}>
            <span role="cell" className="min-w-0 pr-4 text-sm leading-[21px] font-medium break-words text-ink">{i.name}</span>
            <span role="cell" className="text-sm leading-[21px] text-ink">{i.quantity ?? ''}</span>
            <span role="cell" className="text-sm leading-[21px] text-ink">{formatMoney(i.amount)}</span>
          </div>
        ))}
      </div>
      <div className="mt-5 flex items-center justify-between px-[23px]">
        <p className="text-base leading-6 text-muted">Total paid</p>
        <p className="text-[34px] leading-[51px] font-bold text-ink">{formatMoney(total)}</p>
      </div>
    </section>
  )
}
