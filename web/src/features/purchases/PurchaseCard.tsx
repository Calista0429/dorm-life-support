import { Link } from 'react-router'
import type { PurchaseCardVO } from '../../api/types'
import { shortDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { settleLine } from '../../lib/settleLine'

/** One purchase: its first items, the total and how many roommates have settled (Figma 16:1583, completed style). */
export function PurchaseCard({ roomId, purchase: p }: { roomId: number; purchase: PurchaseCardVO }) {
  const settle = settleLine(p)
  return (
    <article aria-label={p.title} className="flex flex-col rounded-panel border border-line bg-paper px-[23px] pt-[23px] pb-[22px]">
      <h2 className="truncate text-[26px] leading-[39px] font-bold text-ink">{p.title}</h2>
      <p className="mt-1 text-[13px] leading-5 text-muted">{`${p.payerName} · ${shortDate(p.occurredOn)}`}</p>
      <ul className="mt-5 flex flex-col gap-2.5">
        {p.items.slice(0, 3).map((item, i) => (
          <li key={i} className="flex items-baseline justify-between gap-4 text-sm leading-[21px] text-ink">
            <span className="min-w-0 truncate">{item.quantity ? `${item.name} × ${item.quantity}` : item.name}</span>
            <span className="shrink-0 font-medium">{formatMoney(item.amount)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-sm leading-[21px] text-muted">{`${p.itemCount} ${p.itemCount === 1 ? 'item' : 'items'} purchased · Total paid`}</p>
      <p className="text-[34px] leading-[51px] font-bold text-ink">{formatMoney(p.totalAmount)}</p>
      <p className="text-[13px] leading-5 text-green">{`${p.code} · ${settle}`}</p>
      <div aria-hidden className="mt-5 h-px bg-line" />
      <Link
        to={`/rooms/${roomId}/expenses/${p.expenseId}`}
        aria-label={`View ${p.title} purchase & receipt`}
        className="mt-5 self-start text-sm leading-[21px] font-medium text-green hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green"
      >
        View purchase &amp; receipt
      </Link>
    </article>
  )
}
